import { describe, expect, it } from "vitest";

import { merged } from "./merge";
import { mergedDays, type Day } from "./settings/hours";

describe("a change a colleague made meanwhile", () => {
  it("keeps what was typed, and takes the rest as it is now", () => {
    const read = { name: "Teren 1", price: "120", sportIds: ["tennis"], version: "a" };
    expect(merged(read, { ...read, name: "Terenul mare" }, { ...read, price: "140", version: "b" })).toEqual({
      name: "Terenul mare",
      price: "140",
      sportIds: ["tennis"],
      version: "b",
    });
  });

  it("keeps the days that were changed here, and takes the others", () => {
    const day = (weekday: Day["weekday"], opensAt: string): Day => ({
      weekday,
      hours: [{ opensAt, closesAt: "22:00" }],
    });
    const read = [day("mon", "08:00"), day("tue", "08:00"), day("wed", "08:00")];
    expect(
      mergedDays(read, [day("mon", "09:00"), read[1], read[2]], [read[0], day("tue", "07:00"), read[2]]),
    ).toEqual([day("mon", "09:00"), day("tue", "07:00"), day("wed", "08:00")]);
  });
});
