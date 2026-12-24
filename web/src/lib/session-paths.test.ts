import { describe, expect, it } from "vitest";

import { needsAccount, safeNext, welcomeAddress, withoutLanguage } from "./session-paths";

describe("needsAccount", () => {
  it("is true for the four tabs, anything under them and the team dashboard", () => {
    for (const path of [
      "/",
      "/games",
      "/games/",
      "/games/42",
      "/courts",
      "/profile",
      "/en",
      "/ro/games",
      "/team",
      "/ro/team",
    ]) {
      expect(needsAccount(path), path).toBe(true);
    }
  });

  it("is false for the public pages and for pages that do not exist", () => {
    for (const path of [
      "/welcome",
      "/en/welcome",
      "/reset-password",
      "/gallery/tokens",
      "/g/7KQ2",
      "/ro/g/7KQ2",
      "/gamesx",
      "/i/abc",
    ]) {
      expect(needsAccount(path), path).toBe(false);
    }
  });
});

describe("withoutLanguage", () => {
  it("takes the language off the front", () => {
    expect(withoutLanguage("/en/games")).toBe("/games");
    expect(withoutLanguage("/ro")).toBe("/");
    expect(withoutLanguage("/games")).toBe("/games");
    expect(withoutLanguage("/english")).toBe("/english");
  });
});

describe("safeNext", () => {
  it("accepts a page of this website, with its sheets", () => {
    expect(safeNext("/games")).toBe("/games");
    expect(safeNext("/games?view=list&sheet=game:42")).toBe("/games?view=list&sheet=game:42");
    expect(safeNext("/ro/profile?sheet=profile-name#top")).toBe("/ro/profile?sheet=profile-name#top");
    expect(safeNext("/")).toBe("/");
  });

  it("accepts an invite page with the visitor's choice", () => {
    expect(safeNext("/g/7KQ2?spot=def")).toBe("/g/7KQ2?spot=def");
    expect(
      welcomeAddress("/ro/g/7KQ2?times=2026-12-12.evening%2C2026-12-13.morning", { language: "ro" }),
    ).toBe("/ro/welcome?next=%2Fro%2Fg%2F7KQ2%3Ftimes%3D2026-12-12.evening%252C2026-12-13.morning");
  });

  it("refuses anything that could lead to another website", () => {
    for (const value of [
      "https://example.com/games",
      "//example.com",
      "/\\example.com",
      "/\texample.com",
      "\\example.com",
      "javascript:alert(1)",
      "games",
      "",
      null,
      undefined,
      `/${"a".repeat(2001)}`,
    ]) {
      expect(safeNext(value), String(value)).toBeNull();
    }
  });

  it("refuses Welcome itself and the API", () => {
    expect(safeNext("/welcome")).toBeNull();
    expect(safeNext("/welcome?next=%2Fwelcome")).toBeNull();
    expect(safeNext("/en/welcome?sheet=signin")).toBeNull();
    expect(safeNext("/api/v1/auth/sign-out")).toBeNull();
  });
});

describe("welcomeAddress", () => {
  it("remembers the page to return to", () => {
    expect(welcomeAddress("/games?sheet=game:42")).toBe("/welcome?next=%2Fgames%3Fsheet%3Dgame%3A42");
    expect(welcomeAddress("/ro/games", { language: "ro" })).toBe("/ro/welcome?next=%2Fro%2Fgames");
  });

  it("is plain Welcome when there is nothing to return to", () => {
    expect(welcomeAddress(null)).toBe("/welcome");
    expect(welcomeAddress("/")).toBe("/welcome");
    expect(welcomeAddress("https://example.com")).toBe("/welcome");
  });

  it("opens Welcome back and says the session ended", () => {
    expect(welcomeAddress("/profile", { expired: true })).toBe(
      "/welcome?session=expired&next=%2Fprofile&sheet=signin",
    );
    expect(welcomeAddress("/", { expired: true })).toBe("/welcome?session=expired&sheet=signin");
  });
});
