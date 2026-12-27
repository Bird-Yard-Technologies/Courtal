import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Which scripts a page may run (COURTAL-293), so one that somebody managed to get into a page does not.
 *
 * Next.js puts small scripts of its own inside every page. A nonce for them would mean rendering every page for each
 * request. Instead:
 * - A page that is wholly built ahead, such as the app's tabs and the venue calendar, is the same file for
 *   everybody: its own scripts are allowed by their hashes, and no other inline script runs.
 * - A page that is finished for each request (an invite, a group, one booking) has scripts that are not known
 *   ahead, so inline script elements stay allowed there. Scripts from other addresses, handlers such as
 *   `onerror="..."` and `eval` are blocked on every page.
 */

/** Google's sign-in and its map: the only scripts from elsewhere (features/auth/google.ts, organise/google-maps.ts). */
const FROM_GOOGLE = [
  "https://accounts.google.com/gsi/",
  "https://maps.googleapis.com/maps/api/js",
  "https://maps.googleapis.com/maps/api/js/",
  "https://maps.googleapis.com/maps-api-v3/",
];

const INLINE_SCRIPT = /<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g;

/** The hashes of the scripts inside a page, as a policy names them. */
export function inlineHashes(html: string): string[] {
  const hashes = [...html.matchAll(INLINE_SCRIPT)].map(
    ([, script]) => `'sha256-${createHash("sha256").update(script).digest("base64")}'`,
  );
  return [...new Set(hashes)];
}

/** The whole policy. `hashes`: of the page's own scripts, when they are all known. */
export function policyWith(hashes: string[] | null, development = false): string {
  const inline = hashes ?? ["'unsafe-inline'"];
  // React's development build uses eval for its error messages.
  const scripts = ["'self'", ...inline, ...FROM_GOOGLE, ...(development ? ["'unsafe-eval'"] : [])];
  return [
    // As infra/Caddyfile has it for what does not come from here: a page's own policy replaces that one.
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
    `script-src ${scripts.join(" ")}`,
    "script-src-attr 'none'",
    // Google's map draws in workers it makes itself.
    "worker-src 'self' blob:",
  ].join("; ");
}

/** The pages Next.js built, as `next start` serves them. */
const BUILT = path.join(/* turbopackIgnore: true */ process.cwd(), ".next", "server", "app");

/** A page's own address, "/ro/games": never one that leads out of the folder. */
const PLAIN = /^(\/[a-z0-9-]+)+$/;

/** The hashes of a page that is wholly built ahead, or `null`. */
export function hashesOf(page: string, folder = BUILT): string[] | null {
  if (!PLAIN.test(page)) return null;
  const file = path.join(/* turbopackIgnore: true */ folder, page);
  if (!existsSync(`${file}.html`) || !existsSync(`${file}.meta`)) return null;
  const meta = JSON.parse(readFileSync(`${file}.meta`, "utf8")) as { postponed?: unknown };
  // Finished for each request, with scripts that are not in the file.
  if (meta.postponed !== undefined) return null;
  return inlineHashes(readFileSync(`${file}.html`, "utf8"));
}

const known = new Map<string, string>();

/** The policy of a page, by its address with the language. Read from the build once. */
export function policyOf(page: string): string {
  const development = process.env.NODE_ENV === "development";
  const usual = policyWith(null, development);
  if (development) return usual;
  const before = known.get(page);
  if (before) return before;
  let hashes: string[] | null;
  try {
    hashes = hashesOf(page);
  } catch {
    // Better the weaker policy than a page that does not open.
    hashes = null;
  }
  // Addresses that are not pages of the build are endless, so only the pages are kept.
  if (!hashes) return usual;
  const policy = policyWith(hashes);
  known.set(page, policy);
  return policy;
}

/** `enforce` blocks; anything else only tells the browser's console what would be blocked. */
export const policyHeader = () =>
  process.env.COURTAL_SCRIPT_POLICY === "enforce"
    ? "Content-Security-Policy"
    : "Content-Security-Policy-Report-Only";
