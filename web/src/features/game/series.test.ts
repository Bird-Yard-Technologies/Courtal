import { describe, expect, it } from "vitest";

import { messagesFor } from "@/i18n/messages";

import {
  liveSeries,
  repeatOf,
  seriesActions,
  seriesDone,
  seriesLine,
  seriesNote,
  unconfirmed,
  whenRepeating,
  type Game,
  type Series,
} from "./series";

const en = messagesFor("en").gameSheet;
const ro = messagesFor("ro").gameSheet;

/** Every Wednesday at 19:00 in Cluj; the next game to add is on 23 December. */
const series = (changes: Partial<Series> = {}): Series => ({
  groupId: null,
  id: "9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f",
  repeat: "weekly",
  status: "active",
  weekday: "wed",
  startTime: "19:00",
  endsOn: null,
  nextDay: "2026-12-23",
  latestGameId: "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a",
  ...changes,
});

/** The game of Wednesday 16 December 2026, 19:00-20:30 in Cluj. */
const game = (changes: Partial<Pick<Game, "series" | "startsAt">> = {}) => ({
  series: series(),
  startsAt: "2026-12-16T17:00:00Z",
  ...changes,
});

describe("a repeating game", () => {
  it("repeats while its series goes on, also when paused", () => {
    expect(repeatOf(game())).toBe("weekly");
    expect(repeatOf(game({ series: series({ repeat: "biweekly" }) }))).toBe("biweekly");
    expect(repeatOf(game({ series: series({ status: "paused" }) }))).toBe("weekly");
  });

  it("does not repeat without a series, once the series ended, or before it is loaded", () => {
    expect(repeatOf(game({ series: undefined }))).toBeNull();
    expect(repeatOf(game({ series: series({ status: "ended" }) }))).toBeNull();
    expect(repeatOf(undefined)).toBeNull();
    expect(liveSeries(game({ series: series({ status: "ended" }) }))).toBeUndefined();
    expect(liveSeries(game())?.id).toBe(series().id);
  });

  it("is not every Wednesday when this one game was moved to another day or time", () => {
    expect(repeatOf(game({ startsAt: "2026-12-17T17:00:00Z" }))).toBeNull();
    expect(repeatOf(game({ startsAt: "2026-12-16T18:00:00Z" }))).toBeNull();
    expect(repeatOf(game({ startsAt: null }))).toBeNull();
  });

  it("goes by the day and time in Cluj, and takes a time with seconds", () => {
    // 23:30 on Wednesday in Cluj is 21:30 UTC; the same game in summer is at 20:30 UTC.
    expect(
      repeatOf(game({ series: series({ startTime: "23:30:00" }), startsAt: "2026-12-16T21:30:00Z" })),
    ).toBe("weekly");
    expect(repeatOf(game({ startsAt: "2026-07-15T16:00:00Z" }))).toBe("weekly");
  });

  it("writes When as the prototype does", () => {
    const times = { startsAt: "2026-12-16T17:00:00Z", endsAt: "2026-12-16T18:30:00Z" };
    expect(whenRepeating(times, "weekly", en, "en")).toBe("Every Wednesday, 19:00-20:30");
    expect(whenRepeating(times, "biweekly", en, "en")).toBe("Every other Wednesday, 19:00-20:30");
    expect(whenRepeating(times, "weekly", ro, "ro")).toBe("În fiecare miercuri, 19:00-20:30");
    expect(whenRepeating({ ...times, endsAt: null }, "biweekly", ro, "ro")).toBe(
      "O dată la două săptămâni, miercuri, 19:00",
    );
  });
});

describe("the series block", () => {
  it("says how the series repeats", () => {
    expect(seriesLine(series(), en, "en")).toBe("Every Wednesday at 19:00");
    expect(seriesLine(series({ repeat: "biweekly", weekday: "sun", startTime: "09:30:00" }), en, "en")).toBe(
      "Every other Sunday at 09:30",
    );
    expect(seriesLine(series({ weekday: "mon" }), ro, "ro")).toBe("În fiecare luni la 19:00");
  });

  it("says which game is added next, or that the series is paused", () => {
    expect(seriesNote(series(), en, "en")).toBe("The game on Wed 23 Dec is added 3 days before it.");
    expect(seriesNote(series(), ro, "ro")).toBe("Meciul din Mie 23 dec se adaugă cu 3 zile înainte.");
    expect(seriesNote(series({ status: "paused" }), en, "en")).toBe("Paused. No new games until you resume.");
    expect(seriesNote(series({ nextDay: null }), en, "en")).toBeNull();
    expect(seriesNote(series({ status: "ended", nextDay: null }), en, "en")).toBeNull();
  });

  it("offers Pause and End while it goes on, Resume and End when paused, nothing once ended", () => {
    expect(seriesActions(series())).toEqual(["pause", "end"]);
    expect(seriesActions(series({ status: "paused" }))).toEqual(["resume", "end"]);
    expect(seriesActions(series({ status: "ended" }))).toEqual([]);
  });

  it("says what happened", () => {
    expect(seriesDone("pause", en)).toBe("Series paused");
    expect(seriesDone("resume", en)).toBe("Series resumed");
    expect(seriesDone("end", ro)).toBe("Serie încheiată");
  });
});

describe("who has not confirmed yet", () => {
  const person = (userId: string | null, confirmed?: boolean) => ({
    userId,
    firstName: "Vlad",
    initial: "V",
    organiser: false,
    guest: userId === null,
    confirmed,
  });

  it("lists the players carried over who have not confirmed, by user id", () => {
    const roster: Game["roster"] = [
      { positionId: "gk", total: 2, filled: 2, players: [person("a", true), person("b", false)] },
      { positionId: "def", total: 4, filled: 3, players: [person("c"), person(null), person("d", false)] },
    ];
    expect([...unconfirmed({ roster })]).toEqual(["b", "d"]);
    expect(unconfirmed(undefined).size).toBe(0);
  });
});
