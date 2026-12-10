import { describe, expect, it } from "vitest";

import {
  addDays,
  bucharestDate,
  bucharestHour,
  bucharestTime,
  bucharestToday,
  daysFrom,
  fullDate,
  longDate,
  nextDay,
  shortDate,
  spokenDate,
  weekdayIndex,
  weekdayOf,
} from "./dates";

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

describe("game times in Bucharest", () => {
  it("turns UTC timestamps into the day and time in Bucharest, in winter and in summer", () => {
    expect(bucharestTime("2026-12-12T17:00:00Z")).toBe("19:00");
    expect(bucharestTime("2026-07-12T17:00:00Z")).toBe("20:00");
    expect(bucharestDate("2026-12-12T22:30:00Z")).toBe("2026-12-13");
  });

  it("writes a date at the start of a line", () => {
    expect(longDate("2026-12-05", "en")).toBe("Saturday 5 Dec");
    expect(longDate("2026-12-05", "ro")).toBe("Sâmbătă 5 dec");
  });

  it("counts weekdays from Monday and steps over the end of a year", () => {
    expect(weekdayIndex("2026-12-07")).toBe(0);
    expect(weekdayIndex("2026-12-13")).toBe(6);
    expect(nextDay("2026-12-31")).toBe("2027-01-01");
  });
});

describe("the hour and spoken dates", () => {
  it("reads the hour in Bucharest, in winter and in summer", () => {
    expect(bucharestHour(new Date("2026-12-10T10:30:00Z"))).toBe(12);
    expect(bucharestHour(new Date("2026-07-10T10:30:00Z"))).toBe(13);
    expect(bucharestHour(new Date("2026-12-10T22:00:00Z"))).toBe(0);
  });

  it("writes a date in full for screen readers", () => {
    expect(spokenDate("2026-12-09", "en")).toBe("Wednesday 9 December");
    expect(spokenDate("2026-12-09", "ro")).toBe("miercuri, 9 decembrie");
  });
});

describe("title dates", () => {
  it("writes short and full dates, capitalised", () => {
    expect(shortDate("2026-12-02", "en")).toBe("Wed 2 Dec");
    expect(shortDate("2026-12-02", "ro")).toBe("Mie 2 dec");
    expect(fullDate("2026-12-04", "en")).toBe("Friday 4 December");
    expect(fullDate("2026-12-04", "ro")).toBe("Vineri 4 decembrie");
  });

  it("adds days over the end of a year", () => {
    expect(addDays("2026-12-28", 6)).toBe("2027-01-03");
  });
});
