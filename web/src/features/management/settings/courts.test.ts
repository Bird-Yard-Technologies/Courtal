import { describe, expect, it } from "vitest";

import { firstCourt, hasName, inputOf, moved, nextName, priceFrom, withSport } from "./courts";

describe("the next court's name", () => {
  const usual = (n: number) => `Teren ${n}`;
  const names = (...list: string[]) => list.map((name) => ({ name }));

  it("counts on from the last one", () => {
    expect(nextName(names("Teren 1", "Teren 2", "Teren 3"), usual)).toBe("Teren 4");
    expect(nextName(names("Teren 3", "Teren 1"), usual)).toBe("Teren 4");
    expect(nextName(names("Teren 1", "Padel 1"), usual)).toBe("Padel 2");
  });

  it("is the usual name after one without a number", () => {
    expect(nextName(names("Teren 1", "Central"), usual)).toBe("Teren 3");
    expect(nextName([], usual)).toBe("Teren 1");
  });
});

it("takes the price as people type it", () => {
  expect(["120", " 120 lei", "150 RON", "0"].map(priceFrom)).toEqual([120, 120, 150, 0]);
  expect(["", "12,5", "-5", "mult", "10001"].map(priceFrom)).toEqual([null, null, null, null, null]);
});

it("says what is missing", () => {
  expect(inputOf({ ...firstCourt("  ") })).toEqual({ missing: ["name", "price"] });
  expect(inputOf({ ...firstCourt("Teren 1 "), price: "120" })).toMatchObject({
    name: "Teren 1",
    pricePerHourRon: 120,
  });
});

it("brings the sport's usual surface, and keeps one it is played on too", () => {
  const clay = firstCourt("Teren 1");
  expect(withSport(clay, "padel")).toMatchObject({ sportIds: ["padel"], surface: "artificial_grass" });
  expect(withSport({ ...clay, surface: "hard" }, "basketball").surface).toBe("hard");
});

it("moves a court by one", () => {
  expect(moved(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
  expect(moved(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
});

it("knows a name another court has, whatever its capitals", () => {
  const courts = [{ name: "Teren 1" }, { name: "Terenul mic" }];
  expect(hasName(courts, " terenul MIC ")).toBe(true);
  expect(hasName(courts, "Terenul  mic")).toBe(true);
  expect(hasName(courts, "Terenulmic")).toBe(true);
  expect(hasName(courts, "Teren 2")).toBe(false);
});
