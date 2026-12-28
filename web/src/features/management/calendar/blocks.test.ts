import { describe, expect, it } from "vitest";

import { blockedCount, lastFits, takenDays, usualLast, withoutBlock } from "./blocks";

describe("a repeating block", () => {
  it("lists what is taken day by day, with its hours, and counts a cut day once", () => {
    const time = (day: string, courtId: string, from: number, to: number, free: boolean) => ({
      day,
      courtId,
      free,
      startsAt: `${day}T${from}:00:00Z`,
      endsAt: `${day}T${to}:00:00Z`,
    });
    const times = [
      time("2026-12-18", "1", 10, 22, true),
      time("2026-12-18", "2", 10, 13, true),
      time("2026-12-18", "2", 13, 14, false),
      time("2026-12-18", "2", 14, 18, true),
      time("2026-12-18", "2", 18, 22, false),
      time("2026-12-19", "1", 10, 22, false),
    ];
    expect(takenDays(times)).toEqual([
      { day: "2026-12-18", courts: [{ courtId: "2", hours: ["15:00-16:00", "20:00-24:00"] }] },
      { day: "2026-12-19", courts: [{ courtId: "1", hours: ["12:00-24:00"] }] },
    ]);
    expect(blockedCount(times)).toBe(2);
  });

  it("opens all the parts of a day on its court, or everything from that day on", () => {
    const block = (id: string, courtId: string, startsAt: string, seriesId: string | null = "s") => ({
      id,
      courtId,
      startsAt,
      endsAt: startsAt,
      seriesId,
      reason: "other" as const,
      lengthMinutes: 60,
      version: 1,
    });
    const morning = block("morning", "1", "2026-12-18T06:00:00Z");
    const evening = block("evening", "1", "2026-12-18T16:00:00Z");
    const other = block("other", "2", "2026-12-18T06:00:00Z");
    const before = block("before", "1", "2026-12-17T06:00:00Z");
    const after = block("after", "2", "2026-12-19T06:00:00Z");
    const alone = block("alone", "1", "2026-12-18T10:00:00Z", null);
    const all = [before, morning, alone, evening, other, after];
    const ids = (gone: typeof alone, following?: boolean) =>
      withoutBlock(all, gone, following).map(({ id }) => id);
    expect(ids(evening)).toEqual(["before", "alone", "other", "after"]);
    expect(ids(evening, true)).toEqual(["before", "alone"]);
    expect(ids(alone)).toEqual(["before", "morning", "evening", "other", "after"]);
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
