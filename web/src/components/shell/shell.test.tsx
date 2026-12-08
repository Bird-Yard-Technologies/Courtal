import { describe, expect, it } from "vitest";

import { TABS, tabOf } from "./AppShell";

describe("tabOf", () => {
  it("finds the tab of the address's first segment", () => {
    expect(tabOf(null)).toBe("home");
    expect(tabOf("courts")).toBe("courts");
    expect(tabOf("games")).toBe("games");
    expect(tabOf("profile")).toBe("profile");
  });

  it("falls back to Home for anything else", () => {
    expect(tabOf("gallery")).toBe("home");
  });

  it("lists the four tabs in the prototype's order", () => {
    expect(TABS.map((tab) => tab.href)).toEqual(["/", "/courts", "/games", "/profile"]);
  });
});
