import { describe, expect, it } from "vitest";

import { organiseReference } from "@/lib/reference/seed";

import type { MyCourtBooking } from "../booking/booking";
import {
  bookableLengths,
  bookingAt,
  freeAt,
  gameTimes,
  keepsCourt,
  organiseFrom,
  organiseOn,
  usableBookings,
  whenOf,
} from "./court";
import type { Game } from "./edit";
import { initialState, makeReducer } from "./form";
import { parsePreset, presetActions } from "./preset";

const reference = organiseReference("en");
const state = {
  ...initialState(reference, "tennis"),
  venueId: "enjoy",
  venueText: "Enjoy",
  day: "2026-12-12",
  time: "19:00",
  lengthMinutes: 90 as const,
};
const booking = {
  id: "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c01",
  venueId: "enjoy",
  sportId: "tennis",
  startsAt: "2026-12-12T17:00:00Z",
  endsAt: "2026-12-12T18:30:00Z",
  lengthMinutes: 90,
  status: "confirmed",
  gameId: null,
} as MyCourtBooking;
const game = {
  sportId: "tennis",
  court: "have",
  venue: { id: "enjoy", name: "Enjoy" },
  startsAt: "2026-12-12T17:00:00Z",
  lengthMinutes: 90,
  courtBooking: {
    bookingId: booking.id,
    courtName: "Teren 1",
    startsAt: "2026-12-12T18:00:00Z",
    endsAt: "2026-12-12T19:30:00Z",
  },
} as Game;

describe("bookableLengths", () => {
  const venue = (sportIds: string[], lengthsMinutes: number[]) => ({
    courtBooking: {
      sportIds,
      rules: {
        slotStepMinutes: 30 as const,
        lengthsMinutes,
        minNoticeMinutes: 60,
        maxDaysAhead: 14,
        cancelNoticeMinutes: 240,
      },
      courtCount: 5,
      coveredCourts: null,
      surfaces: [],
      priceFromRon: 130,
      openingHours: { days: [] },
      about: null,
    },
  });

  it("has the lengths both the venue and a game can have, for its sports only", () => {
    expect(bookableLengths(venue(["tennis"], [60, 90, 180]), "tennis")).toEqual([60, 90]);
    expect(bookableLengths(venue(["tennis"], [60]), "football")).toEqual([]);
    expect(bookableLengths({ courtBooking: null }, "tennis")).toEqual([]);
    expect(bookableLengths(undefined, "tennis")).toEqual([]);
  });
});

describe("keepsCourt", () => {
  it("holds while the game stays where it was, or goes to where the venue moved the court", () => {
    expect(keepsCourt(state, game)).toBe(true);
    expect(keepsCourt({ ...state, time: "20:00" }, game)).toBe(true);
    expect(keepsCourt({ ...state, time: "21:00" }, game)).toBe(false);
    expect(keepsCourt({ ...state, lengthMinutes: 60 }, game)).toBe(false);
    expect(keepsCourt({ ...state, venueId: "porumb" }, game)).toBe(false);
    expect(keepsCourt({ ...state, court: "find_later" }, game)).toBe(false);
    expect(keepsCourt(state, { ...game, courtBooking: undefined })).toBe(false);
  });
});

describe("my bookings", () => {
  const days = ["2026-12-12", "2026-12-13"];

  it("offers those at this venue that no game is on, in the form's days", () => {
    const others: MyCourtBooking[] = [
      { ...booking, venueId: "porumb" },
      { ...booking, gameId: "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a" },
      { ...booking, startsAt: "2026-12-20T17:00:00Z", endsAt: "2026-12-20T18:30:00Z" },
      { ...booking, status: "cancelled" },
    ];
    expect(usableBookings([booking, ...others], state, days)).toEqual([booking]);
  });

  it("uses the one at the form's day, start and length", () => {
    expect(bookingAt([booking], state)).toBe(booking);
    expect(bookingAt([booking], { ...state, lengthMinutes: 60 })).toBeNull();
    expect(whenOf(booking)).toEqual({ day: "2026-12-12", time: "19:00", lengthMinutes: 90 });
  });

  it("opens Organise filled in for a booking", () => {
    const entry = organiseOn(booking, "2026-12-10")!;
    expect(entry).toBe("organise:have:tennis:enjoy:2026-12-12:19.00-90");
    const preset = parsePreset(entry.slice("organise:".length))!;
    const reduce = makeReducer(reference);
    const filled = presetActions(preset, { name: "Enjoy", cityId: "cluj", sportIds: ["tennis"] }).reduce(
      reduce,
      initialState(reference),
    );
    expect(filled).toMatchObject({
      venueId: "enjoy",
      day: "2026-12-12",
      time: "19:00",
      lengthMinutes: 90,
      bookCourt: false,
    });
  });

  it("does not for one a game cannot be on", () => {
    expect(organiseOn(booking, "2026-12-05")).toBeNull();
    expect(organiseOn({ ...booking, gameId: "x" }, "2026-12-10")).toBeNull();
    expect(organiseFrom({ ...booking, gameId: "x" }, "2026-12-01")).toBeNull();
    expect(organiseOn({ ...booking, venueId: null }, "2026-12-10")).toBeNull();
  });
});

describe("organiseFrom", () => {
  it("is the day a game can first be on a booking further ahead", () => {
    expect(organiseFrom(booking, "2026-12-01")).toBe("2026-12-06");
    expect(organiseOn(booking, "2026-12-06")).not.toBeNull();
    expect(organiseFrom(booking, "2026-12-10")).toBe("2026-12-10");
    expect(organiseFrom(booking, "2026-12-13")).toBeNull();
  });
});

describe("gameTimes", () => {
  it("leaves out the starts a game cannot have", () => {
    const at = (time: string) => ({
      startsAt: `2026-12-12T${time}:00+02:00`,
      endsAt: "2026-12-12T23:00:00+02:00",
      priceRon: 130,
    });
    const times = ["05:30", "06:00", "18:15", "18:30", "18:45"].map(at);
    expect(gameTimes(times)).toEqual([times[1], times[3]]);
  });
});

describe("freeAt", () => {
  it("finds the free time at the form's start, never a taken one", () => {
    const times = [
      { startsAt: "2026-12-12T17:00:00Z", endsAt: "2026-12-12T18:00:00Z", priceRon: null },
      { startsAt: "2026-12-12T18:00:00Z", endsAt: "2026-12-12T19:00:00Z", priceRon: 130 },
    ];
    expect(freeAt(times, "20:00")).toBe(times[1]);
    expect(freeAt(times, "19:00")).toBeNull();
    expect(freeAt(undefined, "19:00")).toBeNull();
  });
});
