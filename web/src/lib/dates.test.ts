import { describe, expect, it } from "vitest";

import { bucharestToday, daysFrom, weekdayOf } from "./dates";

describe("dates in Bucharest", () => {
  it("knows today in Bucharest, which is ahead of UTC", () => {
    // 23:30 UTC on 9 December is 01:30 on 10 December in Bucharest.
    expect(bucharestToday(new Date("2026-12-09T23:30:00Z"))).toBe("2026-12-10");
    expect(bucharestToday(new Date("2026-12-09T12:00:00Z"))).toBe("2026-12-09");
  });

  it("lists the next seven days from today, across the end of a month", () => {
    const days = daysFrom("2026-12-28", 7, "en");
    expect(days.map((d) => d.date)).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
    expect(days[0]).toEqual({ date: "2026-12-28", initial: "M", day: 28, label: "Monday 28 December" });
  });

  it("writes days in Romanian", () => {
    const [thursday] = daysFrom("2026-12-10", 1, "ro");
    expect(thursday.initial).toBe("J");
    expect(thursday.label).toBe("joi, 10 decembrie");
    expect(weekdayOf("2026-12-09", "ro")).toBe("miercuri");
    expect(weekdayOf("2026-12-09", "en")).toBe("Wednesday");
  });
});
