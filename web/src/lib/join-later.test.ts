// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";

import { rememberJoin, takeJoin } from "./join-later";

describe("joining after signing up", () => {
  beforeEach(() => sessionStorage.clear());

  it("goes on once, for the same link", () => {
    rememberJoin("g/7KMQ");
    expect(takeJoin("g/OTHR")).toBe(false);
    expect(takeJoin("g/7KMQ")).toBe(true);
    expect(takeJoin("g/7KMQ")).toBe(false);
  });

  it("is forgotten after an hour, and nothing broken counts", () => {
    rememberJoin("j/V6MR", 0);
    expect(takeJoin("j/V6MR", 60 * 60 * 1000)).toBe(false);
    sessionStorage.setItem("courtal:join-later", "{");
    expect(takeJoin("j/V6MR")).toBe(false);
  });
});
