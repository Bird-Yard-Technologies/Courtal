import { describe, expect, it } from "vitest";

import { organiseReference } from "@/lib/reference/seed";

import { asksScope, editInput, hidesRepeat, rebased, stateFromGame, type Game } from "./edit";
import { canCreate, makeReducer, toGameInput } from "./form";

const reference = organiseReference("en");
const TODAY = "2026-12-10";

type RosterPlayer = Game["roster"][number]["players"][number];

const you: RosterPlayer = {
  userId: "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63",
  firstName: "Iarina",
  initial: "I",
  organiser: true,
  guest: false,
};
const named = (firstName: string): RosterPlayer => ({
  userId: null,
  firstName,
  initial: firstName.charAt(0),
  organiser: false,
  guest: true,
});
const joined = (firstName: string): RosterPlayer => ({
  userId: "5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4",
  firstName,
  initial: firstName.charAt(0),
  organiser: false,
  guest: false,
});

/** Screenshot 16-organiser: Football 6v6 at Făget on Saturday 12 December at 19:00, with Vlad and Mara. */
function football(changes: Partial<Game> = {}): Game {
  return {
    groupId: null,
    lateCancelHours: null,
    id: "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a",
    code: "7KQ2WD",
    notes: null,
    inviteLink: "https://courtal.ro/g/7KQ2WD",
    status: "scheduled",
    title: "Football 6v6",
    sportId: "football",
    formatId: "6v6",
    positionsEnabled: true,
    levelId: "adv",
    cityId: "cluj",
    venue: { id: "faget", name: "Făget Sport Arena" },
    court: "have",
    startsAt: "2026-12-12T17:00:00Z",
    endsAt: "2026-12-12T19:00:00Z",
    candidateDays: [],
    timeWindowIds: [],
    lengthMinutes: 120,
    repeat: "once",
    openToEveryone: true,
    publicPositionIds: ["def", "fwd"],
    linkJoin: "approval",
    roster: [
      { positionId: "gk", total: 2, filled: 1, players: [you] },
      { positionId: "def", total: 4, filled: 1, players: [named("Vlad")] },
      { positionId: "mid", total: 4, filled: 0, players: [] },
      { positionId: "fwd", total: 2, filled: 1, players: [named("Mara")] },
    ],
    spotsOpen: 9,
    createdAt: "2026-12-08T10:00:00Z",
    ...changes,
  };
}

describe("Edit game", () => {
  it("fills the form in from the game", () => {
    const state = stateFromGame(reference, football(), TODAY);
    expect(state).toMatchObject({
      sportId: "football",
      formatId: "6v6",
      positionsOn: true,
      levelId: "adv",
      cityId: "cluj",
      venueId: "faget",
      court: "have",
      day: "2026-12-12",
      time: "19:00",
      lengthMinutes: 120,
      repeat: "once",
      openToEveryone: true,
      linkJoin: "approval",
      adding: null,
    });
    expect(state.slots).toEqual([
      [{ kind: "you" }],
      [{ kind: "name", name: "Vlad" }],
      [],
      [{ kind: "name", name: "Mara" }],
    ]);
    // Goalkeeper and midfielder are not open to strangers.
    expect(state.closedRows).toEqual([0, 2]);
    expect(canCreate(state)).toBe(true);
  });

  it("sends back the game it was filled in from when nothing is changed", () => {
    const input = toGameInput(reference, stateFromGame(reference, football(), TODAY));
    expect(input).toMatchObject({
      sportId: "football",
      formatId: "6v6",
      positionsEnabled: true,
      levelId: "adv",
      cityId: "cluj",
      venueId: "faget",
      customVenueName: null,
      court: "have",
      day: "2026-12-12",
      startTime: "19:00",
      candidateDays: [],
      timeWindowIds: [],
      lengthMinutes: 120,
      repeat: "once",
      openToEveryone: true,
      publicPositionIds: ["def", "fwd"],
      linkJoin: "approval",
      organiserPositionId: "gk",
      namedPlayers: [
        { positionId: "def", name: "Vlad" },
        { positionId: "fwd", name: "Mara" },
      ],
    });
  });

  it("keeps a full game open to everyone, so a spot that frees up is in the list again", () => {
    const full = football({
      positionsEnabled: false,
      openToEveryone: true,
      publicPositionIds: [],
      roster: [
        {
          positionId: null,
          total: 12,
          filled: 12,
          players: [you, ...Array.from({ length: 11 }, (_, i) => named(`P${i}`))],
        },
      ],
    });
    expect(toGameInput(reference, stateFromGame(reference, full, TODAY)).openToEveryone).toBe(true);
    const closed = stateFromGame(reference, { ...full, openToEveryone: false }, TODAY);
    expect(toGameInput(reference, closed).openToEveryone).toBe(false);
  });

  it("puts everyone in one row for a game without positions", () => {
    const game = football({
      positionsEnabled: false,
      openToEveryone: true,
      publicPositionIds: [],
      roster: [{ positionId: null, total: 12, filled: 3, players: [you, named("Vlad"), named("Mara")] }],
    });
    const state = stateFromGame(reference, game, TODAY);
    expect(state.positionsOn).toBe(false);
    expect(state.slots).toEqual([
      [{ kind: "you" }, { kind: "name", name: "Vlad" }, { kind: "name", name: "Mara" }],
    ]);
    expect(state.closedRows).toEqual([]);
    expect(toGameInput(reference, state)).toMatchObject({
      positionsEnabled: false,
      organiserPositionId: null,
      openToEveryone: true,
      publicPositionIds: [],
    });
  });

  it("keeps the days and times of a game with no court yet, without the days that have passed", () => {
    const game = football({
      court: "find_later",
      venue: { id: null, name: "" },
      startsAt: null,
      endsAt: null,
      candidateDays: ["2026-12-09", "2026-12-12", "2026-12-10"],
      timeWindowIds: ["evening"],
      openToEveryone: false,
      publicPositionIds: [],
    });
    const state = stateFromGame(reference, game, TODAY);
    expect(state).toMatchObject({
      court: "find_later",
      day: null,
      time: null,
      venueId: null,
      days: ["2026-12-10", "2026-12-12"],
      windows: ["evening"],
      closedRows: [],
    });
    expect(canCreate(state)).toBe(true);
  });

  it("puts the venue's name in the search field, chosen or typed", () => {
    expect(stateFromGame(reference, football(), TODAY)).toMatchObject({
      venueId: "faget",
      venueText: "Făget Sport Arena",
    });
    const typed = stateFromGame(
      reference,
      football({ venue: { id: null, name: "Behind the school" } }),
      TODAY,
    );
    expect(typed).toMatchObject({ venueId: null, venueText: "Behind the school" });
    expect(toGameInput(reference, typed)).toMatchObject({
      venueId: null,
      customVenueName: "Behind the school",
    });
  });

  it("keeps a friend with an account as someone the organiser added", () => {
    const game = football({
      roster: [{ positionId: "gk", total: 2, filled: 2, players: [you, joined("Dan")] }],
    });
    expect(stateFromGame(reference, game, TODAY).slots[0]).toEqual([
      { kind: "you" },
      { kind: "friend", userId: "5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4", firstName: "Dan" },
    ]);
  });

  describe("of a series", () => {
    const series = (status: "active" | "paused" | "ended"): Game["series"] => ({
      groupId: null,
      id: "9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f",
      repeat: "weekly",
      status,
      weekday: "sat",
      startTime: "19:00",
      endsOn: null,
      nextDay: status === "ended" ? null : "2026-12-19",
      latestGameId: null,
    });
    const weekly = (status: "active" | "paused" | "ended" = "active") =>
      football({ repeat: "weekly", series: series(status) });

    it("asks what the edit changes while the series goes on, also when paused", () => {
      expect(asksScope(weekly())).toBe(true);
      expect(asksScope(weekly("paused"))).toBe(true);
      expect(asksScope(weekly("ended"))).toBe(false);
      expect(asksScope(football())).toBe(false);
      expect(asksScope(undefined)).toBe(false);
      expect(asksScope(null)).toBe(false);
    });

    it("shows Repeat only with This and the next ones", () => {
      expect(hidesRepeat(weekly(), "this")).toBe(true);
      expect(hidesRepeat(weekly(), "following")).toBe(false);
      expect(hidesRepeat(weekly("ended"), "following")).toBe(true);
      // A game that is not in a series can start one.
      expect(hidesRepeat(football(), "this")).toBe(false);
    });

    it("sends how the game repeats unchanged with Only this game", () => {
      const state = { ...stateFromGame(reference, weekly(), TODAY), repeat: "biweekly" as const };
      const input = toGameInput(reference, state);
      expect(editInput(input, weekly(), "this").repeat).toBe("weekly");
      expect(editInput(input, weekly(), "following").repeat).toBe("biweekly");
      expect(editInput({ ...input, repeat: "once" }, weekly(), "following").repeat).toBe("once");
    });
  });

  describe("with someone who joined by themselves", () => {
    const mihai = { ...joined("Mihai"), joined: true };
    const theirs = { kind: "joined", userId: mihai.userId, firstName: "Mihai", positionId: "mid" };
    const game = football({
      roster: [
        { positionId: "gk", total: 2, filled: 1, players: [you] },
        { positionId: "mid", total: 4, filled: 1, players: [mihai] },
      ],
    });
    const state = stateFromGame(reference, game, TODAY);
    const change = makeReducer(reference);

    it("shows them at their position, and does not send them", () => {
      expect(state.slots.map((row) => row.map((spot) => spot.kind))).toEqual([["you"], [], ["joined"], []]);
      expect(state.slots[2]).toEqual([theirs]);
      expect(toGameInput(reference, state).namedPlayers).toEqual([]);
    });

    it("does not take them out", () => {
      expect(change(state, { type: "remove", row: 2, index: 0 }).slots[2]).toEqual([theirs]);
    });

    it("keeps them when the positions or the format change", () => {
      const without = change(state, { type: "positions", on: false });
      expect(without.slots).toEqual([[{ kind: "you" }, theirs]]);
      expect(change(without, { type: "positions", on: true }).slots[2]).toEqual([theirs]);
      // Football 5v5 has no midfielders: the server refuses that, and the form still shows who is in.
      expect(change(state, { type: "format", formatId: "5v5" }).slots.flat()).toContainEqual(theirs);
    });
  });
});

describe("a game changed on another device while its form was open (COURTAL-401)", () => {
  const before = stateFromGame(reference, football(), TODAY);
  const later = stateFromGame(
    reference,
    football({
      startsAt: "2026-12-13T08:00:00Z",
      endsAt: "2026-12-13T10:00:00Z",
      venue: { id: "gheorgheni", name: "Baza Sportivă Gheorgheni" },
    }),
    TODAY,
  );

  it("keeps the new time and place, and what was typed here", () => {
    const merged = rebased({ ...before, notes: "Aduceți mingi." }, before, later);
    expect(merged).toMatchObject({ venueId: "gheorgheni", day: "2026-12-13", time: "10:00" });
    expect(merged.notes).toBe("Aduceți mingi.");
  });

  it("does not put back a time that was changed there too", () => {
    expect(rebased({ ...before, time: "21:00" }, before, later).time).toBe("10:00");
  });

  it("sends what the form started from", () => {
    const game = football({ revision: "abc" });
    const input = toGameInput(reference, stateFromGame(reference, game, TODAY));
    expect(editInput(input, game, "this").basedOn).toBe("abc");
  });
});
