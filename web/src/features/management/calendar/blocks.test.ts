import { describe, expect, it } from "vitest";

import { lastFits, takenDays, usualLast } from "./blocks";

describe("a repeating block", () => {
  it("lists the taken courts day by day", () => {
    const time = (day: string, courtId: string, free: boolean) => ({
      day,
      courtId,
      free,
      startsAt: `${day}T13:00:00Z`,
    });
    expect(
      takenDays([
        time("2026-12-18", "1", true),
        time("2026-12-18", "2", false),
        time("2026-12-19", "1", false),
        time("2026-12-19", "2", false),
        time("2026-12-20", "1", true),
      ]),
    ).toEqual([
      { day: "2026-12-18", courtIds: ["2"] },
      { day: "2026-12-19", courtIds: ["1", "2"] },
    ]);
  });

  it("ends after its first day, and not further than the API takes", () => {
    expect(usualLast("day", "2026-12-18")).toBe("2026-12-19");
    expect(lastFits("day", "2026-12-18", "2026-12-18")).toBe(false);
    expect(lastFits("day", "2026-12-18", "2027-02-18")).toBe(true);
    expect(lastFits("day", "2026-12-18", "2027-02-19")).toBe(false);
    expect(lastFits("week", "2026-12-18", "2026-12-24")).toBe(false);
    expect(lastFits("week", "2026-12-18", "2027-12-19")).toBe(true);
    expect(lastFits("week", "2026-12-18", "2027-12-20")).toBe(false);
  });
});
