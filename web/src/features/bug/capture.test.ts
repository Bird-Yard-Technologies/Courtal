// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { copied } from "./capture";

describe("what the screenshot copies", () => {
  it("leaves out an image that has not loaded, so the copy never waits for it", () => {
    const lazy = document.createElement("img");
    Object.defineProperty(lazy, "complete", { value: false });
    const loaded = document.createElement("img");
    Object.defineProperty(loaded, "complete", { value: true });
    expect(copied(lazy)).toBe(false);
    expect(copied(loaded)).toBe(true);
  });

  it("keeps everything else", () => {
    expect(copied(document.createElement("div"))).toBe(true);
    expect(copied(document.createTextNode("Home"))).toBe(true);
  });
});
