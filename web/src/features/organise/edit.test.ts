import { describe, expect, it } from "vitest";

import { organiseReference } from "@/lib/reference/seed";

import { editable, stateFromGame, type Game } from "./edit";
import { canCreate, toGameInput } from "./form";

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
    id: "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a",
    code: "7KQ2WD",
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

  it("can be used for a game whose other players were added by name, and not yet when someone joined", () => {
    expect(editable(football())).toBe(true);
    expect(
      editable(
        football({ roster: [{ positionId: "gk", total: 2, filled: 2, players: [you, joined("Dan")] }] }),
      ),
    ).toBe(false);
  });
});
