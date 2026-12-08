import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { proxy } from "./proxy";

function rewriteOf(path: string, acceptLanguage?: string) {
  const request = new NextRequest(`http://localhost${path}`, {
    headers: acceptLanguage ? { "accept-language": acceptLanguage } : {},
  });
  const rewrite = proxy(request).headers.get("x-middleware-rewrite");
  return rewrite ? new URL(rewrite).pathname + new URL(rewrite).search : null;
}

describe("proxy", () => {
  it("serves pages in Romanian to a Romanian browser, at the same address", () => {
    expect(rewriteOf("/", "ro-RO,ro;q=0.9,en;q=0.8")).toBe("/ro");
    expect(rewriteOf("/games?sheet=sample", "ro")).toBe("/ro/games?sheet=sample");
  });

  it("serves pages in English to every other browser", () => {
    expect(rewriteOf("/courts", "en-GB")).toBe("/en/courts");
    expect(rewriteOf("/courts", "hu-HU,ro;q=0.5")).toBe("/en/courts");
    expect(rewriteOf("/courts")).toBe("/en/courts");
  });

  it("leaves addresses that already name a language alone", () => {
    expect(rewriteOf("/en/games", "ro")).toBeNull();
    expect(rewriteOf("/ro", "en")).toBeNull();
  });
});
