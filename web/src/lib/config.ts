/**
 * Website configuration from environment variables.
 *
 * Server-side only: none of these values is sent to the browser. The browser calls the API through the
 * website's own `/api` path, which `next.config.ts` forwards to `COURTAL_API_URL`.
 */

/** The local backend, used when `COURTAL_API_URL` is not set. */
export const DEFAULT_API_URL = "http://localhost:8080";

/** The Prism mock server started by `npm run mock` in `api/`. */
export const MOCK_API_URL = "http://localhost:4010";

/**
 * Checks and normalises an API address: it must be an absolute http or https URL. The result has no
 * trailing slash, so paths such as `/api/v1/version` can be appended directly.
 */
export function resolveApiUrl(value: string | undefined): string {
  const raw = value?.trim() || DEFAULT_API_URL;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`COURTAL_API_URL is not a valid URL: "${raw}"`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`COURTAL_API_URL must start with http:// or https://, got "${raw}"`);
  }
  return `${url.origin}${url.pathname}`.replace(/\/+$/, "");
}

/** The backend (or mock server) address the website talks to. */
export function apiUrl(): string {
  return resolveApiUrl(process.env.COURTAL_API_URL);
}
