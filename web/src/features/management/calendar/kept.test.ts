// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";

import { forgetKept, readKept, writeKept, type Kept } from "./kept";

const kept = { draft: { name: "Dan P.", phone: "0700 000 124" }, repeats: false } as Kept;

describe("a half-typed booking", () => {
  beforeEach(() => sessionStorage.clear());

  it("is there again for the same venue, until it is forgotten", () => {
    expect(readKept("one")).toBeNull();
    writeKept("one", kept);
    expect(readKept("one")).toEqual(kept);
    expect(readKept("two")).toBeNull();
    forgetKept();
    expect(readKept("one")).toBeNull();
  });

  it("is nothing when what is stored cannot be read", () => {
    sessionStorage.setItem("courtal:typed-booking", "{");
    expect(readKept("one")).toBeNull();
  });
});
