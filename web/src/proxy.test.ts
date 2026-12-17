import { readdirSync } from "node:fs";

import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { proxy } from "./proxy";

type Options = { language?: string; cookies?: string; https?: boolean; host?: string };

function ask(path: string, { language, cookies, https, host = "localhost" }: Options = {}) {
  const headers: Record<string, string> = { host };
  if (language) headers["accept-language"] = language;
  if (cookies) headers.cookie = cookies;
  if (https) headers["x-forwarded-proto"] = "https";
  return proxy(new NextRequest(`http://${host}${path}`, { headers }));
}

const SIGNED_IN = "courtal_session=token";

function rewriteOf(path: string, language?: string, cookies = SIGNED_IN) {
  const rewrite = ask(path, { language, cookies }).headers.get("x-middleware-rewrite");
  return rewrite ? new URL(rewrite).pathname + new URL(rewrite).search : null;
}

function redirectOf(path: string, options: Options = {}) {
  const response = ask(path, options);
  const location = response.headers.get("location");
  return location ? new URL(location).pathname + new URL(location).search : null;
}

describe("the language", () => {
  it("serves pages in Romanian to a Romanian browser, at the same address", () => {
    expect(rewriteOf("/", "ro-RO,ro;q=0.9,en;q=0.8")).toBe("/ro");
    expect(rewriteOf("/games?sheet=sample", "ro")).toBe("/ro/games?sheet=sample");
  });

  it("serves pages in English to every other browser", () => {
    expect(rewriteOf("/courts", "en-GB")).toBe("/en/courts");
    expect(rewriteOf("/courts", "hu-HU,ro;q=0.5")).toBe("/en/courts");
    expect(rewriteOf("/courts")).toBe("/en/courts");
  });

  it("serves the language picked by hand while signed in, whatever the browser's (COURTAL-196)", () => {
    expect(rewriteOf("/games", "en-GB", `${SIGNED_IN}; courtal_language=ro`)).toBe("/ro/games");
    expect(rewriteOf("/", "ro", "courtal_signed_in=1; courtal_language=en")).toBe("/en");
    // Public pages too.
    expect(rewriteOf("/g/7KQ2", "en-GB", `${SIGNED_IN}; courtal_language=ro`)).toBe("/ro/g/7KQ2");
    // Signed out, the browser decides, and so it does for a cookie that names no language.
    expect(rewriteOf("/welcome", "en-GB", "courtal_language=ro")).toBe("/en/welcome");
    expect(rewriteOf("/games", "en-GB", `${SIGNED_IN}; courtal_language=hu`)).toBe("/en/games");
  });

  it("keeps the choice for as long as the person comes back", () => {
    const cookies = (value: string) => ask("/games", { cookies: value }).headers.get("set-cookie") ?? "";
    expect(cookies(`${SIGNED_IN}; courtal_language=ro`)).toContain("courtal_language=ro");
    expect(cookies(SIGNED_IN)).not.toContain("courtal_language");
  });

  it("leaves addresses that already name a language alone", () => {
    expect(rewriteOf("/en/games", "ro")).toBeNull();
    expect(rewriteOf("/ro", "en")).toBeNull();
  });
});

describe("pages that need an account", () => {
  it("send a signed-out visitor to Welcome, which remembers the page", () => {
    expect(redirectOf("/games")).toBe("/welcome?next=%2Fgames");
    expect(redirectOf("/games?view=list&sheet=game:42")).toBe(
      "/welcome?next=%2Fgames%3Fview%3Dlist%26sheet%3Dgame%3A42",
    );
    expect(redirectOf("/profile")).toBe("/welcome?next=%2Fprofile");
    expect(redirectOf("/courts")).toBe("/welcome?next=%2Fcourts");
    // Home is where signing in leads anyway.
    expect(redirectOf("/")).toBe("/welcome");
    expect(ask("/games").status).toBe(307);
  });

  it("keep the language an address names", () => {
    expect(redirectOf("/ro/games")).toBe("/ro/welcome?next=%2Fro%2Fgames");
    expect(redirectOf("/en")).toBe("/en/welcome?next=%2Fen");
  });

  it("open with the backend's session cookie", () => {
    expect(redirectOf("/games", { cookies: "courtal_session=token" })).toBeNull();
    expect(rewriteOf("/games", "ro", "courtal_session=token")).toBe("/ro/games");
  });

  it("open with the website's own cookie, long after the access token ran out", () => {
    expect(redirectOf("/profile", { cookies: "courtal_signed_in=1" })).toBeNull();
    expect(rewriteOf("/profile", "en", "courtal_signed_in=1")).toBe("/en/profile");
  });

  it("cover every page under src/app/[lang]/(app)", () => {
    const pages = readdirSync("src/app/[lang]/(app)", { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => `/${entry.name}`);
    expect(pages.length).toBeGreaterThan(0);
    for (const page of ["/", ...pages]) expect(redirectOf(page), page).toMatch(/^\/welcome/);
  });
});

describe("pages that need no account", () => {
  it("open for everyone", () => {
    for (const page of ["/welcome", "/welcome?next=%2Fgames", "/reset-password?token=abc", "/gallery"]) {
      expect(redirectOf(page), page).toBeNull();
      expect(rewriteOf(page, "en", ""), page).toBe(`/en${page}`);
    }
    expect(redirectOf("/no-such-page")).toBeNull();
  });
});

describe("the website's own cookie", () => {
  const setCookie = (path: string, options: Options) => ask(path, options).headers.get("set-cookie");

  it("is set again with every tab a signed-in person opens", () => {
    for (const page of ["/", "/games", "/en/games", "/profile?sheet=profile-name"]) {
      const cookie = setCookie(page, { cookies: SIGNED_IN });
      expect(cookie, page).toContain("courtal_signed_in=1");
      expect(cookie).toContain("Path=/");
      expect(cookie).toContain("Max-Age=34560000");
      expect(cookie?.toLowerCase()).toContain("samesite=lax");
      // Scripts clear it on sign-out, so it is not httpOnly. It holds no secret.
      expect(cookie?.toLowerCase()).not.toContain("httponly");
    }
  });

  it("is only sent over HTTPS on an HTTPS website", () => {
    expect(setCookie("/games", { cookies: SIGNED_IN })?.toLowerCase()).not.toContain("secure");
    expect(setCookie("/games", { cookies: SIGNED_IN, https: true })?.toLowerCase()).toContain("secure");
  });

  it("is not set on the pages that need no account, where a session that ended stays forgotten", () => {
    expect(setCookie("/welcome", { cookies: SIGNED_IN })).toBeNull();
    expect(setCookie("/reset-password", { cookies: SIGNED_IN })).toBeNull();
  });

  it("is not set for a visitor without a session", () => {
    expect(setCookie("/welcome", {})).toBeNull();
    expect(setCookie("/games", { cookies: "courtal_signed_in=1" })).toBeNull();
  });
});

describe("the venue calendar's address", () => {
  const pageOf = (path: string, host: string, options: Options = {}) => {
    const response = ask(path, { host, language: "ro", cookies: SIGNED_IN, ...options });
    expect(response.headers.get("location"), path).toBeNull();
    const rewrite = response.headers.get("x-middleware-rewrite");
    return rewrite ? new URL(rewrite).pathname + new URL(rewrite).search : null;
  };

  it("shows the management pages, in the browser's language", () => {
    for (const host of ["management.courtal.ro", "management.localhost:3000", "Management.Courtal.ro"]) {
      expect(pageOf("/", host), host).toBe("/ro/management");
    }
    expect(pageOf("/settings?court=2", "management.courtal.ro")).toBe("/ro/management/settings?court=2");
    expect(pageOf("/settings", "management.courtal.ro", { language: "de" })).toBe("/en/management/settings");
    expect(pageOf("/en/settings", "management.courtal.ro")).toBe("/en/management/settings");
    expect(pageOf("/ro", "management.courtal.ro")).toBe("/ro/management");
  });

  it("never shows the Courtal app", () => {
    for (const page of ["/games", "/ro/games", "/welcome", "/g/abc", "/management"]) {
      const shown = pageOf(page, "management.courtal.ro");
      expect(shown, page).toBe(`/ro/management${page.replace("/ro", "")}`);
    }
  });

  it("sends a signed-out visitor to its own Welcome from every page but the open ones", () => {
    const host = "management.courtal.ro";
    expect(redirectOf("/", { host })).toBe("/welcome");
    expect(redirectOf("/settings?court=2", { host })).toBe("/welcome?next=%2Fsettings%3Fcourt%3D2");
    expect(redirectOf("/en/settings", { host })).toBe("/en/welcome?next=%2Fen%2Fsettings");
    expect(redirectOf("/no-such-page", { host })).toBe("/welcome?next=%2Fno-such-page");
    expect(ask("/", { host }).headers.get("location")).toBe("http://management.courtal.ro/welcome");
    for (const page of ["/welcome?sheet=signin", "/reset-password?token=abc"]) {
      expect(pageOf(page, host, { cookies: "" }), page).toBe(`/ro/management${page}`);
    }
  });

  it("remembers that the browser is signed in, as Courtal does", () => {
    const setCookie = (path: string) =>
      ask(path, { host: "management.courtal.ro", cookies: SIGNED_IN }).headers.get("set-cookie");
    expect(setCookie("/settings")).toContain("courtal_signed_in=1");
    // Without a domain, the cookie belongs to this address only.
    expect(setCookie("/")?.toLowerCase()).not.toContain("domain");
    expect(setCookie("/welcome")).toBeNull();
  });

  it("is the only one that shows the management pages", () => {
    for (const host of ["courtal.ro", "localhost:3000", "courtal.ro.management.example"]) {
      for (const page of [
        "/management",
        "/management/settings",
        "/ro/management",
        "//management",
        "/%6Danagement",
      ]) {
        expect(pageOf(page, host), `${host}${page}`).toBe("/ro/not-found");
      }
    }
    // Only the folder itself, not addresses that start the same way.
    expect(pageOf("/managements", "courtal.ro")).toBe("/ro/managements");
  });
});
