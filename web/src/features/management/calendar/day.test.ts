import { describe, expect, it } from "vitest";

import type { ManagedVenue } from "../venue";
import {
  closedIn,
  dateFrom,
  dayTitle,
  emptyDay,
  phoneText,
  shownHours,
  spanOn,
  spotAt,
  timeOf,
  type Schedule,
} from "./day";

const DATE = "2026-12-18";
const item = (startsAt: string, endsAt: string) => ({ startsAt, endsAt });
const schedule = (parts: { hours?: [string, string][]; bookings?: object[]; blocks?: object[] }) =>
  ({
    courts: [{ id: "1", name: "Teren 1", active: true }],
    days: [
      {
        courtId: "1",
        date: DATE,
        hours: (parts.hours ?? []).map(([opensAt, closesAt]) => ({ opensAt, closesAt })),
        closedReason: null,
      },
    ],
    bookings: parts.bookings ?? [],
    blocks: parts.blocks ?? [],
  }) as Schedule;

describe("a day's times", () => {
  it("are in Bucharest, summer and winter", () => {
    expect(spanOn(DATE, item("2026-12-18T17:00:00Z", "2026-12-18T18:30:00Z"))).toEqual({
      from: 1140,
      to: 1230,
    });
    expect(spanOn("2026-07-18", item("2026-07-18T16:00:00Z", "2026-07-18T17:00:00Z"))).toEqual({
      from: 1140,
      to: 1200,
    });
  });

  it("end at midnight, and leave out what is on another day", () => {
    const night = item("2026-12-18T21:00:00Z", "2026-12-18T23:00:00Z");
    expect(spanOn(DATE, night)).toEqual({ from: 1380, to: 1440 });
    expect(spanOn("2026-12-19", night)).toEqual({ from: 0, to: 60 });
    expect(spanOn("2026-12-20", night)).toBeNull();
    expect(spanOn(DATE, item("2026-12-18T21:00:00Z", "2026-12-18T22:00:00Z"))).toEqual({
      from: 1380,
      to: 1440,
    });
  });

  it("are written with two digits", () => {
    expect([timeOf(0), timeOf(570), timeOf(1440)]).toEqual(["00:00", "09:30", "24:00"]);
  });
});

describe("the hours a day shows", () => {
  it("go from the first opening to the last closing, in whole hours", () => {
    expect(
      shownHours(
        schedule({
          hours: [
            ["07:30", "13:00"],
            ["15:00", "22:30"],
          ],
        }),
        DATE,
      ),
    ).toEqual({
      from: 420,
      to: 1380,
    });
  });

  it("make room for a booking outside them, but not for a long block", () => {
    const early = item("2026-12-18T04:00:00Z", "2026-12-18T05:00:00Z");
    const allNight = item("2026-12-18T18:00:00Z", "2026-12-18T22:00:00Z");
    expect(shownHours(schedule({ hours: [["08:00", "22:00"]], bookings: [early] }), DATE).from).toBe(360);
    expect(shownHours(schedule({ hours: [["08:00", "22:00"]], blocks: [allNight] }), DATE).to).toBe(1320);
    // A block that would not show at all still does.
    expect(shownHours(schedule({ hours: [["08:00", "22:00"]], blocks: [early] }), DATE).from).toBe(360);
  });

  it("are a plain day when every court is closed", () => {
    expect(shownHours(schedule({}), DATE)).toEqual({ from: 480, to: 1320 });
  });

  it("leave out the midday break and the time after closing", () => {
    const open = [
      { from: 480, to: 780 },
      { from: 900, to: 1200 },
    ];
    expect(closedIn({ from: 420, to: 1320 }, open)).toEqual([
      { from: 420, to: 480 },
      { from: 780, to: 900 },
      { from: 1200, to: 1320 },
    ]);
    expect(closedIn({ from: 420, to: 1320 }, [])).toEqual([{ from: 420, to: 1320 }]);
    expect(closedIn({ from: 480, to: 780 }, open.slice(0, 1))).toEqual([]);
  });
});

describe("an empty spot", () => {
  const around = { taken: [{ from: 600, to: 690 }], shown: { from: 420, to: 1380 }, step: 30, length: 60 };

  it("starts on the grid and is as long as a usual booking", () => {
    expect(spotAt(915, around)).toEqual({ from: 900, to: 960 });
    expect(spotAt(944, around)).toEqual({ from: 930, to: 990 });
  });

  it("fits between bookings and before closing", () => {
    expect(spotAt(580, around)).toEqual({ from: 570, to: 600 });
    expect(spotAt(1370, around)).toEqual({ from: 1350, to: 1380 });
    // Right after a booking that does not end on the grid.
    expect(spotAt(650, { ...around, taken: [{ from: 600, to: 645 }] })).toEqual({ from: 645, to: 705 });
    // Moved up when the rest of the gap is too short.
    expect(spotAt(640, { ...around, taken: [{ from: 645, to: 700 }] })).toEqual({ from: 615, to: 645 });
  });

  it("is not on a booking, outside the day or in a gap too short for any booking", () => {
    expect(spotAt(600, around)).toBeNull();
    expect(spotAt(1380, around)).toBeNull();
    const gap = [
      { from: 600, to: 645 },
      { from: 660, to: 700 },
    ];
    expect(spotAt(650, { ...around, taken: gap })).toBeNull();
  });
});

describe("a day before its bookings arrive", () => {
  const week = (opensAt: string) => ({
    days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((weekday) => ({
      weekday,
      hours: weekday === "sun" ? [] : [{ opensAt, closesAt: "23:00" }],
    })),
  });
  const venue = {
    courts: [
      { id: "1", name: "Teren 1", openingHours: null },
      { id: "2", name: "Teren 2", openingHours: week("09:00") },
    ],
    openingHours: week("07:00"),
    closedDays: [
      { id: "a", date: "2026-12-25", courtId: null, reason: "Crăciun" },
      { id: "b", date: DATE, courtId: "2", reason: null },
    ],
  } as unknown as ManagedVenue;

  it("has each court's own hours, or the venue's", () => {
    const days = emptyDay(venue, "2026-12-17").days;
    expect(days.map((day) => day.hours[0].opensAt)).toEqual(["07:00", "09:00"]);
    expect(emptyDay(venue, "2026-12-20").days.every((day) => day.hours.length === 0)).toBe(true);
  });

  it("knows the closed days of the venue and of one court", () => {
    expect(emptyDay(venue, "2026-12-25").days.map((day) => day.closedReason)).toEqual(["Crăciun", "Crăciun"]);
    expect(emptyDay(venue, DATE).days.map((day) => day.hours.length)).toEqual([1, 0]);
  });
});

describe("the words", () => {
  it("write the day as in the design", () => {
    expect(dayTitle("2026-11-06", "ro")).toBe("Vineri, 6 nov");
    expect(dayTitle(DATE, "en")).toBe("Friday, 18 Dec");
  });

  it("write a Romanian phone number as people do", () => {
    expect(phoneText("+40700000124")).toBe("0700 000 124");
    expect(phoneText("+36301234567")).toBe("+36301234567");
  });

  it("only take a real date from the address", () => {
    expect(dateFrom("2026-12-18")).toBe("2026-12-18");
    for (const value of [null, "", "2026-02-30", "2026-13-01", "18.12.2026", "2026-12-18x"]) {
      expect(dateFrom(value), String(value)).toBeNull();
    }
  });
});
