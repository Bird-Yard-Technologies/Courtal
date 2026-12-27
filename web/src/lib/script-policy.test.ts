import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { hashesOf, inlineHashes, policyHeader, policyWith } from "./script-policy";

// From `printf 'alert(1)' | openssl dgst -sha256 -binary | base64`.
const ALERT = "'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI='";

describe("which scripts a page may run", () => {
  it("knows a page's own scripts by their hashes, once each, and not the ones in files", () => {
    const html = `<script src="/a.js" async=""></script><script>alert(1)</script><p>x</p><script id="b">alert(1)</script>`;
    expect(inlineHashes(html)).toEqual([ALERT]);
  });

  it("allows no other inline script on a page whose scripts are known", () => {
    const policy = policyWith([ALERT]);
    expect(policy).toContain(`script-src 'self' ${ALERT} https://accounts.google.com/gsi/`);
    expect(policy).not.toContain("unsafe");
  });

  it("blocks handlers, eval and other addresses on every page", () => {
    const policy = policyWith(null);
    expect(policy).toContain("script-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/");
    expect(policy).toContain("script-src-attr 'none'");
    expect(policy).not.toContain("unsafe-eval");
    expect(policy).toContain(
      "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
    );
  });

  it("lets Google's map load all of its own scripts, which come from several folders", () => {
    expect(policyWith([ALERT])).toMatch(/script-src [^;]* https:\/\/maps\.googleapis\.com;/);
  });

  it("only reports until it is turned on", () => {
    expect(policyHeader()).toBe("Content-Security-Policy-Report-Only");
    vi.stubEnv("COURTAL_SCRIPT_POLICY", "enforce");
    expect(policyHeader()).toBe("Content-Security-Policy");
    vi.unstubAllEnvs();
  });
});

describe("the built pages", () => {
  let folder: string;
  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), "courtal-pages-"));
    mkdirSync(path.join(folder, "ro"));
  });
  afterEach(() => rmSync(folder, { recursive: true }));

  const build = (page: string, meta: object) => {
    writeFileSync(path.join(folder, `${page}.html`), "<script>alert(1)</script>");
    writeFileSync(path.join(folder, `${page}.meta`), JSON.stringify(meta));
  };

  it("gives the hashes of a page that is the same for everybody", () => {
    build("ro", {});
    build("ro/games", { headers: {} });
    expect(hashesOf("/ro", folder)).toEqual([ALERT]);
    expect(hashesOf("/ro/games", folder)).toEqual([ALERT]);
  });

  it("gives none for a page finished for each request, one that is not there, or a strange address", () => {
    build("ro/invite", { postponed: "x" });
    expect(hashesOf("/ro/invite", folder)).toBeNull();
    expect(hashesOf("/ro/nothing", folder)).toBeNull();
    expect(hashesOf("/ro/../ro", folder)).toBeNull();
    expect(hashesOf("/ro/%2e%2e/ro", folder)).toBeNull();
  });
});
