import { describe, expect, it } from "vitest";

import { messagesFor } from "@/i18n/messages";

import type { MyGame } from "./card";
import {
  chosenDay,
  dayTitle,
  dotsFor,
  gamesCount,
  joinedGames,
  nextGame,
  onDay,
  organisedLater,
  organisedThisWeek,
} from "./games";
import { parseGamesQuery } from "./games-query";

const en = messagesFor("en").games;
const ro = messagesFor("ro").games;
const WEEK = [
  "2026-12-10",
  "2026-12-11",
  "2026-12-12",
  "2026-12-13",
  "2026-12-14",
  "2026-12-15",
  "2026-12-16",
];

const mine = (startsAt: string | null, status = "scheduled") =>
  ({ id: startsAt ?? "later", startsAt, status }) as unknown as MyGame;

describe("nextGame", () => {
  const now = new Date("2026-12-10T13:00:00Z");
  const joined = (startsAt: string, myStatus: string) => ({ ...mine(startsAt), myStatus }) as MyGame;

  it("is the first with a time that you organise or are in", () => {
    const own = mine("2026-12-12T17:00:00Z");
    expect(nextGame([own, mine(null)], [joined("2026-12-11T17:00:00Z", "accepted")], now)?.id).toBe(
      "2026-12-11T17:00:00Z",
    );
    expect(nextGame([own], [joined("2026-12-11T17:00:00Z", "requested")], now)?.id).toBe(own.id);
  });

  it("is never one that has started or was cancelled", () => {
    expect(nextGame([mine("2026-12-10T12:59:00Z")], [], now)).toBeNull();
    expect(nextGame([mine("2026-12-11T12:00:00Z", "cancelled"), mine(null)], [], now)).toBeNull();
  });
});

describe("the Games tab", () => {
  it("titles the day as today, tomorrow or in full", () => {
    expect(dayTitle("2026-12-10", "2026-12-10", en, "en")).toBe("Today");
    expect(dayTitle("2026-12-11", "2026-12-10", en, "en")).toBe("Tomorrow, Fri 11 Dec");
    expect(dayTitle("2026-12-12", "2026-12-10", en, "en")).toBe("Saturday 12 December");
    expect(dayTitle("2026-12-11", "2026-12-10", ro, "ro")).toBe("Mâine, Vin 11 dec");
    expect(dayTitle("2026-12-12", "2026-12-10", ro, "ro")).toBe("Sâmbătă 12 decembrie");
  });

  it("counts games in both languages", () => {
    expect(gamesCount(1, en, "en")).toBe("1 game");
    expect(gamesCount(2, en, "en")).toBe("2 games");
    expect(gamesCount(2, ro, "ro")).toBe("2 meciuri");
    expect(gamesCount(21, ro, "ro")).toBe("21 de meciuri");
  });

  it("dots a day as the prototype: up to three green, or two and a dark one for your game", () => {
    expect(dotsFor(0, false)).toEqual([]);
    expect(dotsFor(5, false)).toEqual(["open", "open", "open"]);
    expect(dotsFor(5, true)).toEqual(["open", "open", "mine"]);
    expect(dotsFor(0, true)).toEqual(["mine"]);
  });

  it("keeps the day from the address only while it is in this week", () => {
    expect(chosenDay("2026-12-13", WEEK)).toBe("2026-12-13");
    expect(chosenDay("2026-12-02", WEEK)).toBe("2026-12-10");
    expect(chosenDay(null, WEEK)).toBe("2026-12-10");
  });

  it("puts games on their day in Cluj, in time order", () => {
    const late = { startsAt: "2026-12-12T21:30:00Z" }; // 23:30 in Cluj, still the 12th
    const night = { startsAt: "2026-12-12T22:30:00Z" }; // 00:30 on the 13th
    const early = { startsAt: "2026-12-12T08:00:00Z" };
    expect(onDay([late, night, early], "2026-12-12")).toEqual([early, late]);
    expect(onDay([late, night, early], "2026-12-13")).toEqual([night]);
  });

  it("shows only your scheduled games this week that have a time", () => {
    const games = [
      mine("2026-12-12T17:00:00Z"),
      mine("2026-12-19T17:00:00Z"),
      mine(null),
      mine("2026-12-11T17:00:00Z", "cancelled"),
      mine("2026-12-10T08:00:00Z"),
    ];
    expect(organisedThisWeek(games, WEEK).map((g) => g.startsAt)).toEqual([
      "2026-12-10T08:00:00Z",
      "2026-12-12T17:00:00Z",
    ]);
  });

  it("keeps the coming games you are in or asked to join, those without a time last", () => {
    const joined = (id: string, startsAt: string | null, myStatus: string | null, status = "scheduled") =>
      ({ id, startsAt, myStatus, status }) as unknown as MyGame;
    const games = [
      joined("later", null, "accepted"),
      joined("second", "2026-12-12T17:00:00Z", "requested"),
      joined("first", "2026-12-11T17:00:00Z", "reserve"),
      joined("not answered", "2026-12-11T17:00:00Z", null),
      joined("not this week", "2026-12-11T17:00:00Z", "declined_week"),
      joined("cancelled", "2026-12-11T17:00:00Z", "accepted", "cancelled"),
      joined("mine", "2026-12-11T17:00:00Z", "organiser"),
    ];
    expect(joinedGames(games).map((g) => g.id)).toEqual(["first", "second", "later"]);
  });

  it("reads the view, sport and day from the address", () => {
    expect(parseGamesQuery("")).toEqual({ view: "calendar", sport: null, day: null });
    expect(parseGamesQuery("?view=list&sport=tennis&day=2026-12-12&sheet=share:1")).toEqual({
      view: "list",
      sport: "tennis",
      day: "2026-12-12",
    });
    expect(parseGamesQuery("?view=grid&day=tomorrow").view).toBe("calendar");
    expect(parseGamesQuery("?day=tomorrow").day).toBeNull();
  });

  it("keeps your games without a time while one of their days is still ahead", () => {
    const later = (id: string, status = "scheduled") => ({ id, startsAt: null, status }) as unknown as MyGame;
    const games = [
      later("ahead"),
      later("past"),
      later("unknown"),
      later("cancelled", "cancelled"),
      mine("2026-12-12T17:00:00Z"),
    ];
    const days = {
      ahead: ["2026-12-08", "2026-12-12"],
      past: ["2026-12-08", "2026-12-09"],
      cancelled: ["2026-12-12"],
    };
    expect(organisedLater(games, days, "2026-12-10").map((g) => g.id)).toEqual(["ahead", "unknown"]);
  });
});
