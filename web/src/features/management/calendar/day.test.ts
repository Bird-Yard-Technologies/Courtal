import { describe, expect, it } from "vitest";

import type { ManagedVenue } from "../venue";
import {
  dueFor,
  closedIn,
  dateFrom,
  dayChoices,
  dayTitle,
  emptySchedule,
  instantOf,
  isFree,
  isOpen,
  isMember,
  leavesHole,
  minutesIn,
  momentOf,
  nextFree,
  phoneNumber,
  phoneText,
  priceOf,
  sentences,
  shownHours,
  spanOn,
  spotAt,
  spotTitle,
  startOptions,
  takenOn,
  timeOf,
  toReturn,
  totalOf,
  weekdayAndDay,
  weekOf,
  weekTitle,
  type CourtBooking,
  type Schedule,
  toldBy,
} from "./day";

const DATE = "2026-12-18";
const ONE = [{ courtId: "1", date: DATE }];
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

/** A booking and what was collected for it. */
const taken = (
  priceRon: number,
  collected: Partial<CourtBooking["collected"]>,
  more: Partial<CourtBooking> = {},
) =>
  ({
    priceRon,
    paid: true,
    status: "confirmed",
    collected: { cashRon: 0, cardRon: 0, otherRon: 0, ...collected },
    ...more,
  }) as CourtBooking;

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
        ONE,
      ),
    ).toEqual({
      from: 420,
      to: 1380,
    });
  });

  it("make room for a booking outside them, but not for a long block", () => {
    const early = { courtId: "1", ...item("2026-12-18T04:00:00Z", "2026-12-18T05:00:00Z") };
    const allNight = { courtId: "1", ...item("2026-12-18T18:00:00Z", "2026-12-18T22:00:00Z") };
    expect(shownHours(schedule({ hours: [["08:00", "22:00"]], bookings: [early] }), ONE).from).toBe(360);
    expect(shownHours(schedule({ hours: [["08:00", "22:00"]], blocks: [allNight] }), ONE).to).toBe(1320);
    // A block that would not show at all still does.
    expect(shownHours(schedule({ hours: [["08:00", "22:00"]], blocks: [early] }), ONE).from).toBe(360);
  });

  it("are a plain day when every court is closed", () => {
    expect(shownHours(schedule({}), ONE)).toEqual({ from: 480, to: 1320 });
    const late = { courtId: "1", ...item("2026-12-18T18:00:00Z", "2026-12-18T20:30:00Z") };
    expect(shownHours(schedule({ bookings: [late] }), ONE)).toEqual({ from: 480, to: 1380 });
    expect(shownHours(schedule({ blocks: [late] }), ONE)).toEqual({ from: 480, to: 1320 });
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
    const days = emptySchedule(venue, ["2026-12-17"]).days;
    expect(days.map((day) => day.hours[0].opensAt)).toEqual(["07:00", "09:00"]);
    expect(emptySchedule(venue, ["2026-12-20"]).days.every((day) => day.hours.length === 0)).toBe(true);
  });

  it("knows the closed days of the venue and of one court", () => {
    expect(emptySchedule(venue, ["2026-12-25"]).days.map((day) => day.closedReason)).toEqual([
      "Crăciun",
      "Crăciun",
    ]);
    expect(emptySchedule(venue, [DATE]).days.map((day) => day.hours.length)).toEqual([1, 0]);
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

describe("the side panel's helpers", () => {
  it("turn a time in Bucharest into the moment, in winter, in summer and on the nights the clocks change", () => {
    expect(instantOf(DATE, 19 * 60)).toBe("2026-12-18T17:00:00Z");
    expect(instantOf("2026-07-18", 19 * 60)).toBe("2026-07-18T16:00:00Z");
    expect(instantOf(DATE, 0)).toBe("2026-12-17T22:00:00Z");
    expect(instantOf("2026-03-29", 5 * 60)).toBe("2026-03-29T02:00:00Z");
    expect(instantOf("2026-10-25", 5 * 60)).toBe("2026-10-25T03:00:00Z");
    for (const minutes of [0, 450, 1170, 1410]) {
      const at = instantOf(DATE, minutes);
      expect(spanOn(DATE, item(at, at.replace("Z", "Z")))).toBeNull();
      expect(timeOf(spanOn(DATE, item(at, instantOf(DATE, minutes + 30)))!.from)).toBe(timeOf(minutes));
    }
  });

  it("work out the price as the API does", () => {
    const span = (from: number, length: number) => ({ from: from * 60, to: from * 60 + length });
    const plain = (pricePerHourRon: number, length: number) =>
      priceOf({ prices: [], extras: [] }, { id: "1", pricePerHourRon }, DATE, span(10, length));
    expect([plain(120, 60), plain(120, 90), plain(125, 45)]).toEqual([120, 180, 94]);

    // Tuesday 9 June 2026, with Enjoy's 2026 summer prices, as in the backend's CourtPricesTest.
    const weekdays = ["mon", "tue", "wed", "thu", "fri"] as const;
    const all = [...weekdays, "sat", "sun"] as const;
    const season = { courtIds: [], firstDay: "2026-05-01", lastDay: "2026-10-31" };
    const hours = { toTime: "22:00", ...season };
    const summer = {
      prices: [
        { ...hours, weekdays: [...weekdays], fromTime: "16:00", perHourRon: 70, memberPerHourRon: 60 },
        { ...hours, weekdays: [...all], fromTime: "08:00", perHourRon: 60, memberPerHourRon: null },
      ],
      extras: [{ ...hours, weekdays: [...all], fromTime: "21:00", perHourRon: 10 }],
    };
    const price = (date: string, from: number, length: number, member = false) =>
      priceOf(summer, { id: "1", pricePerHourRon: 150 }, date, span(from, length), member);
    expect(price("2026-06-09", 15, 120)).toBe(130);
    expect(price("2026-06-09", 20.5, 90)).toBe(115);
    expect(price("2026-06-13", 18, 60)).toBe(60);
    expect(price("2026-11-01", 18, 90)).toBe(225);
    // A member pays less where the price has one for members, and the same extras (COURTAL-323).
    expect(price("2026-06-09", 15, 120, true)).toBe(120);
    expect(price("2026-06-09", 21, 60, true)).toBe(70);
    expect(price("2026-06-13", 18, 60, true)).toBe(60);
    expect(price("2026-11-01", 18, 90, true)).toBe(225);
  });

  const day = schedule({
    hours: [["08:00", "22:00"]],
    bookings: [{ id: "b", courtId: "1", ...item("2026-12-18T08:00:00Z", "2026-12-18T09:00:00Z") }],
    blocks: [{ id: "k", courtId: "1", ...item("2026-12-18T10:00:00Z", "2026-12-18T11:00:00Z") }],
  });

  it("know when a court is taken, apart from the booking being changed", () => {
    const at = (from: number, to: number) => ({ courtId: "1", from, to });
    expect(takenOn(day, DATE, at(570, 630))).toBe(true);
    expect(takenOn(day, DATE, at(660, 720))).toBe(false);
    expect(takenOn(day, DATE, at(540, 600))).toBe(false);
    expect(takenOn(day, DATE, at(570, 630), "b")).toBe(false);
    expect(takenOn(day, DATE, { ...at(570, 630), courtId: "2" })).toBe(false);
  });

  it("find the next free time on the grid, while the court is open", () => {
    expect(nextFree(day, DATE, { after: 0, step: 30, length: 60 })).toEqual({
      courtId: "1",
      from: 480,
      to: 540,
    });
    expect(nextFree(day, DATE, { after: 581, step: 30, length: 60 })).toEqual({
      courtId: "1",
      from: 660,
      to: 720,
    });
    expect(nextFree(day, DATE, { after: 21 * 60 + 15, step: 30, length: 60 })).toBeNull();
  });

  it("offer every start on the grid, and a booking's own", () => {
    expect(startOptions(60, [])).toHaveLength(24);
    expect(startOptions(30, [645]).slice(20, 24)).toEqual([600, 630, 645, 660]);
  });

  it("name a new booking by the day and the time", () => {
    expect(spotTitle("2026-11-05", 900, "ro")).toBe("Joi, 15:00");
  });
});

describe("the week", () => {
  it("goes from Monday to Sunday", () => {
    expect(weekOf("2026-11-06")).toEqual([
      "2026-11-02",
      "2026-11-03",
      "2026-11-04",
      "2026-11-05",
      "2026-11-06",
      "2026-11-07",
      "2026-11-08",
    ]);
    expect(weekOf("2026-11-02")[0]).toBe("2026-11-02");
    expect(weekOf("2026-11-08")[0]).toBe("2026-11-02");
  });

  it("is named as in the design, also across two months", () => {
    expect(weekTitle(weekOf("2026-11-04"), "ro")).toBe("2-8 nov");
    expect(weekTitle(weekOf("2026-12-01"), "ro")).toBe("30 nov-6 dec");
    expect(weekTitle(weekOf("2026-12-01"), "en")).toBe("30 Nov-6 Dec");
    expect(weekdayAndDay("2026-11-02", "ro")).toEqual(["Lun", "2"]);
    expect(weekdayAndDay("2026-11-07", "ro")).toEqual(["Sâm", "7"]);
  });

  it("shows the hours of all its days", () => {
    const week = schedule({ hours: [["09:00", "21:00"]] });
    week.days.push({
      courtId: "1",
      date: "2026-12-19",
      hours: [{ opensAt: "07:00", closesAt: "22:00" }],
      closedReason: null,
    });
    const days = [ONE[0], { courtId: "1", date: "2026-12-19" }];
    expect(shownHours(week, days)).toEqual({ from: 420, to: 1320 });
  });
});

describe("the days the panel offers (COURTAL-322)", () => {
  it("goes 90 days ahead, and keeps a day in the past that is being changed", () => {
    const days = dayChoices("2026-12-27", "2026-12-28");
    expect(days[0]).toBe("2026-12-27");
    expect(days.at(-1)).toBe("2027-03-27");
    expect(days).toHaveLength(91);
    expect(dayChoices("2026-12-27", "2026-12-20").slice(0, 2)).toEqual(["2026-12-20", "2026-12-27"]);
  });

  it("offers a day further ahead, and the days around it, once each and in order", () => {
    const days = dayChoices("2026-12-27", "2027-04-26");
    expect(days).toContain("2027-04-26");
    expect(days).toContain("2027-04-27");
    expect(days.at(-1)).toBe("2027-05-26");
    expect(new Set(days).size).toBe(days.length);
    expect([...days].sort()).toEqual(days);
    expect(dayChoices("2026-12-27", "2030-06-01")).toContain("2030-06-01");
  });
});

describe("whether a court is open (COURTAL-328)", () => {
  it("needs the whole time, and joins opening times that touch", () => {
    const day = schedule({
      hours: [
        ["08:00", "12:00"],
        ["12:00", "14:00"],
        ["16:00", "22:00"],
      ],
    });
    const open = (from: number, to: number, courtId = "1") =>
      isOpen(day, { courtId, date: DATE, from: from * 60, to: to * 60 });
    expect([open(8, 9), open(11, 13), open(16, 22)]).toEqual([true, true, true]);
    expect([open(7, 9), open(13, 15), open(14, 16), open(21, 23), open(9, 10, "2")]).toEqual(
      Array(5).fill(false),
    );
  });
});

describe("members (COURTAL-323)", () => {
  const members = [
    { id: "m", name: "Ionescu D.", phone: "+40700000124", firstDay: "2026-11-01", lastDay: "2027-04-30" },
  ];

  it("are known by their number, however it is typed", () => {
    for (const typed of [
      "0700 000 124",
      " +40 700 000 124 ",
      "0040700000124",
      "0700.000-124",
      "700 000 124",
      "+40 0700 000 124",
    ]) {
      expect(phoneNumber(typed)).toBe("+40700000124");
      expect(isMember(members, typed, "2026-12-17")).toBe(true);
    }
    for (const typed of ["", "0700", "074455536", "0744 555 3611", "+40 744 555 36"]) {
      expect(phoneNumber(typed)).toBeNull();
    }
    expect(phoneNumber("+36 30 123 4567")).toBe("+36301234567");
    for (const typed of ["", "0700", "Ionescu", "0700 000 125"]) {
      expect(isMember(members, typed, "2026-12-17")).toBe(false);
    }
  });

  it("are members from the first day to the last", () => {
    const on = (date: string) => isMember(members, "0700000124", date);
    expect([on("2026-10-31"), on("2026-11-01"), on("2027-04-30"), on("2027-05-01")]).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });
});

describe("bringing a cancelled booking back (COURTAL-332)", () => {
  const cancelled = {
    courtId: "1",
    startsAt: "2026-12-18T17:00:00Z",
    endsAt: "2026-12-18T18:00:00Z",
  } as CourtBooking;
  const held = (startsAt: string, endsAt: string, courtId = "1") => [{ courtId, startsAt, endsAt }];

  it("is possible while nothing holds any part of its time", () => {
    expect(isFree(schedule({}), cancelled)).toBe(true);
    const next = held("2026-12-18T18:00:00Z", "2026-12-18T19:00:00Z");
    expect(isFree(schedule({ bookings: next }), cancelled)).toBe(true);
    const over = held("2026-12-18T17:30:00Z", "2026-12-18T18:30:00Z");
    expect(isFree(schedule({ bookings: over }), cancelled)).toBe(false);
    expect(isFree(schedule({ blocks: over }), cancelled)).toBe(false);
    const elsewhere = held("2026-12-18T17:00:00Z", "2026-12-18T18:00:00Z", "2");
    expect(isFree(schedule({ bookings: elsewhere }), cancelled)).toBe(true);
  });

  it("says when something happened in Bucharest's time", () => {
    expect(momentOf("2026-12-18T22:30:00Z", "en")).toBe("Saturday, 19 Dec, 00:30");
  });

  it("adds up what a day brings, cash and card apart", () => {
    const booking = (priceRon: number, paidWith: "cash" | "card" | null, paid = true) =>
      taken(priceRon, paid ? { [`${paidWith ?? "other"}Ron`]: priceRon } : {}, { paid });
    expect(totalOf([])).toEqual({ cash: 0, card: 0, other: 0, due: 0, back: 0 });
    expect(
      totalOf([
        booking(120, "cash"),
        booking(30, "cash"),
        booking(180, "card"),
        booking(90, null),
        booking(70, null, false),
      ]),
    ).toEqual({ cash: 150, card: 180, other: 90, due: 70, back: 0 });
  });

  it("keeps what was collected when a booking gets longer, shorter or cancelled (COURTAL-349)", () => {
    const longer = taken(300, { cashRon: 150 }, { paid: false });
    const shorter = taken(100, { cardRon: 150 });
    const cancelled = taken(120, { cashRon: 120 }, { status: "cancelled" });
    const unpaid = taken(80, {}, { status: "cancelled", paid: false });
    expect([longer, shorter, cancelled, unpaid].map(dueFor)).toEqual([150, 0, 0, 0]);
    expect([longer, shorter, cancelled, unpaid].map(toReturn)).toEqual([0, 50, 120, 0]);
    expect(totalOf([longer, shorter, cancelled, unpaid])).toEqual({
      cash: 270,
      card: 150,
      other: 0,
      due: 150,
      back: 170,
    });
  });

  it("knows the days that have 23 and 25 hours", () => {
    expect(minutesIn("2026-12-18")).toBe(1440);
    expect(minutesIn("2027-03-28")).toBe(1380);
    expect(minutesIn("2027-10-31")).toBe(1500);
  });
});

describe("whom the staff may have to call (COURTAL-405)", () => {
  const say = (source: "manual" | "whatsapp" | "app", customerPhone: string | null) =>
    toldBy("Booking cancelled", { source, customerPhone }, "If they do not know yet, call {phone}.");

  it("is who booked by phone, when there is a number", () => {
    expect(say("manual", "+40700000124")).toBe(
      "Booking cancelled. If they do not know yet, call 0700 000 124.",
    );
    expect(say("manual", null)).toBe("Booking cancelled");
    expect(say("whatsapp", "+40700000124")).toBe("Booking cancelled");
    expect(say("app", "+40700000124")).toBe("Booking cancelled");
  });
});

describe("a hole between blocked times", () => {
  const at = (time: string) => `2026-12-18T${time}:00Z`;
  const booking = { courtId: "one", startsAt: at("10:00"), endsAt: at("11:00") };
  const block = (courtId: string, from: string, to: string) =>
    ({ courtId, startsAt: at(from), endsAt: at(to) }) as Parameters<typeof leavesHole>[1][number];

  it("is there when a blocked time touches the booking on its court", () => {
    expect(leavesHole(booking, [block("one", "08:00", "10:00")])).toBe(true);
    expect(leavesHole(booking, [block("one", "11:00", "14:00")])).toBe(true);
    expect(leavesHole(booking, [block("two", "08:00", "10:00"), block("one", "12:00", "14:00")])).toBe(false);
  });
});

it("puts one full stop between sentences", () => {
  expect(sentences("Mutat. Sună la 0744 600 010.", "Ora a rămas liberă.")).toBe(
    "Mutat. Sună la 0744 600 010. Ora a rămas liberă.",
  );
  expect(sentences("Salvat")).toBe("Salvat");
});
