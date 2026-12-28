import { describe, expect, it } from "vitest";

import { isShortened, publicName } from "./public-name";

describe("the name other players see", () => {
  it.each([
    ["Dan Marinescu", "Dan"],
    ["  Ana Maria Pop ", "Ana"],
    ["Ana-Maria", "Ana-Maria"],
    ["Andrei P.", "Andrei P."],
    ["Andrei P. Pop", "Andrei P."],
    ["Ștefan 2", "Ștefan 2"],
    ["Ion Ț", "Ion Ț"],
    ["", ""],
  ])("%s is %s", (typed, shown) => expect(publicName(typed)).toBe(shown));

  it("says when something is left out", () => {
    expect(isShortened("Dan Marinescu")).toBe(true);
    expect(isShortened(" Dan ")).toBe(false);
  });
});
