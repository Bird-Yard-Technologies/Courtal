import { describe, expect, it } from "vitest";

import { organiseReference } from "@/lib/reference/seed";

import {
  canCreate,
  filledCount,
  freeSpots,
  initialState,
  hasPassed,
  LATE_HOURS,
  makeReducer,
  missingIn,
  notesExampleOf,
  partOfField,
  partsOf,
  partValues,
  rowsOf,
  toGameInput,
  venueName,
  type Action,
  type OrganiseState,
} from "./form";

const reference = organiseReference("en");
const reduce = makeReducer(reference);

it("suggests notes that fit the sport (COURTAL-386)", () => {
  expect(notesExampleOf("football")).toBe("notesExample");
  expect(notesExampleOf("tennis")).toBe("notesExampleRacket");
  expect(notesExampleOf("padel")).toBe("notesExampleRacket");
  expect(notesExampleOf("basketball")).toBe("notesExampleTeam");
});

const apply = (state: OrganiseState, ...actions: Action[]) => actions.reduce(reduce, state);

/** The game in screenshot 09-organise: Football 6v6 at Făget, with Vlad in defence and Mara up front. */
function kitGame(): OrganiseState {
  let state = initialState(reference, "football");
  state = apply(
    state,
    { type: "startAdding", row: 1 },
    { type: "draft", value: "Vlad" },
    { type: "confirmAdding" },
    { type: "startAdding", row: 3 },
    { type: "draft", value: " Mara " },
    { type: "confirmAdding" },
    { type: "venue", venueId: "faget" },
    { type: "day", date: "2026-12-12" },
    { type: "hour", hour: 19 },
  );
  return state;
}

describe("a new form", () => {
  it("starts on the sport's default format, with positions, Intermediate and the organiser in the first spot", () => {
    const state = initialState(reference, "football");
    expect(state).toMatchObject({
      sportId: "football",
      formatId: "6v6",
      positionsOn: true,
      levelId: "int",
      cityId: "cluj",
      court: "have",
      lengthMinutes: 90,
      repeat: "once",
      openToEveryone: false,
      linkJoin: "instant",
    });
    expect(rowsOf(reference, state).map((r) => [r.positionId, r.total])).toEqual([
      ["gk", 2],
      ["def", 4],
      ["mid", 2],
      ["fwd", 4],
    ]);
    expect(state.slots).toEqual([[{ kind: "you" }], [], [], []]);
  });

  it("starts on the first sport when the user has no main sport, and in Cluj-Napoca with no city", () => {
    const state = initialState(reference);
    expect(state.sportId).toBe("tennis");
    expect(state.formatId).toBe("doubles");
    expect(state.cityId).toBe("cluj");
  });

  it("starts in any city of the places list, not only the six of the seed (decision D5)", () => {
    expect(initialState(reference, undefined, "sibiu").cityId).toBe("sibiu");
  });
});

describe("players", () => {
  it("adds a typed name to the row's next spot and removes it again, but never the organiser", () => {
    let state = kitGame();
    expect(filledCount(state)).toBe(3);
    expect(state.slots[1]).toEqual([{ kind: "name", name: "Vlad" }]);
    expect(state.slots[3]).toEqual([{ kind: "name", name: "Mara" }]);

    state = apply(state, { type: "remove", row: 1, index: 0 }, { type: "remove", row: 0, index: 0 });
    expect(state.slots[1]).toEqual([]);
    expect(state.slots[0]).toEqual([{ kind: "you" }]);
  });

  it("ignores an empty name and a full row", () => {
    let state = initialState(reference, "football");
    state = apply(
      state,
      { type: "startAdding", row: 0 },
      { type: "draft", value: "   " },
      { type: "confirmAdding" },
    );
    expect(state.slots[0]).toHaveLength(1);
    state = apply(state, { type: "draft", value: "Dan" }, { type: "confirmAdding" });
    state = apply(
      state,
      { type: "startAdding", row: 0 },
      { type: "draft", value: "Ana" },
      { type: "confirmAdding" },
    );
    expect(state.slots[0].map((s) => (s.kind === "name" ? s.name : s.kind))).toEqual(["you", "Dan"]);
    expect(state.adding).toBeNull();
  });

  it("puts people you played with into the first free spot, once each", () => {
    let state = initialState(reference, "tennis", undefined);
    state = apply(state, { type: "format", formatId: "singles" });
    state = apply(state, { type: "invite", userId: "u1", firstName: "Vlad" });
    state = apply(state, { type: "invite", userId: "u1", firstName: "Vlad" });
    expect(state.slots).toEqual([[{ kind: "you" }, { kind: "friend", userId: "u1", firstName: "Vlad" }]]);
    // Singles is full now.
    expect(apply(state, { type: "invite", userId: "u2", firstName: "Ana" })).toEqual(state);
  });

  it("keeps everyone when positions are turned off and on again", () => {
    let state = apply(kitGame(), { type: "positions", on: false });
    expect(rowsOf(reference, state)).toEqual([{ positionId: null, labelId: "player", total: 12 }]);
    expect(state.slots[0].map((s) => (s.kind === "name" ? s.name : s.kind))).toEqual(["you", "Vlad", "Mara"]);

    state = apply(state, { type: "positions", on: true });
    expect(state.slots.map((row) => row.map((s) => (s.kind === "name" ? s.name : s.kind)))).toEqual([
      ["you", "Vlad"],
      ["Mara"],
      [],
      [],
    ]);
  });

  it("brings a format's players back, with those added meanwhile", () => {
    const names = (state: OrganiseState) =>
      state.slots.map((row) => row.map((s) => (s.kind === "name" ? s.name : s.kind)));
    let state = initialState(reference, "tennis", undefined);
    for (const name of ["Ana", "Dan"]) {
      state = apply(
        state,
        { type: "startAdding", row: 0 },
        { type: "draft", value: name },
        { type: "confirmAdding" },
      );
    }
    state = apply(state, { type: "format", formatId: "singles" });
    // Who has no room is named, not lost (COURTAL-430).
    expect(names(state)).toEqual([["you", "Ana"]]);
    expect(state.leftOut).toEqual([{ kind: "name", name: "Dan" }]);
    expect(apply(state, { type: "format", formatId: "doubles" }).leftOut).toEqual([]);
    expect(names(apply(state, { type: "format", formatId: "doubles" }))).toEqual([["you", "Ana", "Dan"]]);

    const add = (name: string) =>
      apply(
        state,
        { type: "remove", row: 0, index: 1 },
        { type: "startAdding", row: 0 },
        { type: "draft", value: name },
        { type: "confirmAdding" },
      );
    expect(names(apply(add("Mara"), { type: "format", formatId: "doubles" }))).toEqual([
      ["you", "Dan", "Mara"],
    ]);
    expect(names(apply(add("Dan"), { type: "format", formatId: "doubles" }))).toEqual([["you", "Dan"]]);
  });

  it("keeps the players when the sport or format changes, at their position when it is there (COURTAL-430)", () => {
    const people = (state: OrganiseState) =>
      state.slots.map((row) => row.map((s) => (s.kind === "name" ? s.name : s.kind)));
    const game = kitGame();
    const at = (state: OrganiseState, name: string) =>
      rowsOf(reference, state)[people(state).findIndex((row) => row.includes(name))].positionId;
    for (const formatId of ["5v5", "7v7"]) {
      const state = apply(game, { type: "format", formatId });
      expect(people(state).flat().sort()).toEqual(["Mara", "Vlad", "you"]);
      expect([at(state, "Vlad"), at(state, "Mara")]).toEqual([at(game, "Vlad"), at(game, "Mara")]);
    }
    const tennis = apply(game, { type: "sport", sportId: "tennis" });
    expect(tennis).toMatchObject({ formatId: "doubles", venueId: null, leftOut: [] });
    expect(people(tennis)).toEqual([["you", "Vlad", "Mara"]]);
  });
});

describe("where and when", () => {
  it("offers the city's venues that host the sport, and a typed name elsewhere", () => {
    const cluj = kitGame();
    expect(canCreate(cluj)).toBe(true);

    const bucharest = apply(cluj, { type: "city", cityId: "buc" });
    expect(bucharest.venueId).toBeNull();
    expect(canCreate(bucharest)).toBe(false);
    const typed = apply(bucharest, { type: "venueText", value: "  Arena Nord " });
    expect(canCreate(typed)).toBe(true);
    expect(toGameInput(reference, typed)).toMatchObject({ venueId: null, customVenueName: "Arena Nord" });
  });

  it("needs a venue, a day and a start time before Create game", () => {
    const state = kitGame();
    expect(canCreate({ ...state, day: null })).toBe(false);
    expect(canCreate({ ...state, time: null })).toBe(false);
    expect(canCreate({ ...state, venueId: null, venueText: " " })).toBe(false);
  });

  it("takes the venue from the search, or keeps the place that was typed", () => {
    const picked = kitGame();
    expect(picked).toMatchObject({ venueId: "faget", venueText: venueName(picked) });
    expect(toGameInput(reference, picked)).toMatchObject({ venueId: "faget", customVenueName: null });

    // A name from the search goes into the field as it came, also for a venue the reference data lacks.
    const arena = { name: "Arena Nouă", cityId: "bv", sportIds: ["football", "tennis"] };
    const named = apply(picked, { type: "venue", venueId: "new-venue", ...arena });
    // The search covers the whole country: the game goes to the venue's city (COURTAL-141).
    expect(named).toMatchObject({ venueId: "new-venue", venueText: "Arena Nouă", cityId: "bv" });
    expect(toGameInput(reference, named)).toMatchObject({ venueId: "new-venue", cityId: "bv" });
    expect(apply(picked, { type: "venue", venueId: "nowhere" })).toBe(picked);

    // Typing again drops the venue that was chosen: what is in the field is the place.
    const typed = apply(picked, { type: "venueText", value: "Behind the school " });
    expect(typed.venueId).toBeNull();
    expect(toGameInput(reference, typed)).toMatchObject({
      venueId: null,
      customVenueName: "Behind the school",
    });
  });

  it("keeps a chosen venue through a change of sport or city only if it hosts the sport there", () => {
    const venue = reference.venues.find((v) => v.sports.length > 1)!;
    const [first, second] = venue.sports;
    let state = apply(
      initialState(reference, first, venue.cityId),
      { type: "venue", venueId: venue.id },
      { type: "sport", sportId: second },
    );
    expect(state).toMatchObject({ venueId: venue.id, venueText: venue.name });

    const other = reference.sports.find((s) => !venue.sports.includes(s.id))!;
    state = apply(state, { type: "sport", sportId: other.id });
    expect(state).toMatchObject({ venueId: null, venueText: "" });

    // The same for a venue outside the seed, from what the search said of it.
    const brasov = { name: "Arena Nouă", cityId: "bv", sportIds: [first, second] };
    const there = apply(initialState(reference, first), { type: "venue", venueId: "nou", ...brasov });
    expect(apply(there, { type: "sport", sportId: second }).venueId).toBe("nou");
    expect(apply(there, { type: "sport", sportId: other.id }).venueId).toBeNull();
    expect(apply(there, { type: "city", cityId: "cluj" })).toMatchObject({ venueId: null, venueText: "" });
    // A venue whose sports are not filled in yet takes any sport (decision D5).
    const base = apply(there, { type: "venue", venueId: "baza", ...brasov, sportIds: [] });
    expect(apply(base, { type: "sport", sportId: other.id }).venueId).toBe("baza");

    // A typed place is not tied to a sport or a city.
    state = apply(state, { type: "venueText", value: "Parcul Central" }, { type: "sport", sportId: first });
    expect(apply(state, { type: "city", cityId: "buc" }).venueText).toBe("Parcul Central");
  });
});

describe("one part at a time", () => {
  it("lists the parts in the sheet's order, without Repeat for a game of a series", () => {
    const have = initialState(reference, "football");
    expect(partsOf(have)).toEqual(["venue", "day", "start", "length", "repeat", "join", "notes"]);
    expect(partsOf(have, true)).toEqual(["venue", "day", "start", "length", "join", "notes"]);
    expect(partsOf({ court: "find_later" })).toEqual(["days", "times", "join", "notes"]);
  });

  it("sends the notes for players as typed, or none (COURTAL-214)", () => {
    const notes = (value: string) => toGameInput(reference, apply(kitGame(), { type: "notes", value })).notes;
    expect(notes("  No slide tackles.\nBring two shirts.  ")).toBe("No slide tackles.\nBring two shirts.");
    expect(notes("   ")).toBeNull();
    // Optional: never missing, and what the API says about it has a place.
    expect(missingIn(apply(kitGame(), { type: "notes", value: "" })).notes).toBeUndefined();
    expect(partOfField("notes", { court: "have" })).toBe("notes");
    expect(partOfField("notes", { court: "find_later" })).toBe("notes");
  });

  it("says what is missing: a venue, a day and a start, or days and times for Find one later", () => {
    const fresh = initialState(reference, "football");
    expect(missingIn(fresh)).toEqual({ venue: true, day: true, start: true });
    expect(missingIn(apply(fresh, { type: "venueText", value: "Arena" }))).toEqual({
      day: true,
      start: true,
    });
    expect(missingIn(kitGame())).toEqual({});

    const later = apply(fresh, { type: "court", court: "find_later" });
    expect(missingIn(later)).toEqual({ days: true, times: true });
    expect(missingIn(apply(later, { type: "toggleDay", date: "2026-12-12" }))).toEqual({ times: true });
  });

  it("gives each part a value that changes when the part does", () => {
    const state = kitGame();
    const before = partValues(state);
    const after = partValues(apply(state, { type: "hour", hour: 20 }));
    expect(after.start).not.toBe(before.start);
    expect({ ...after, start: before.start }).toEqual(before);
    expect(partValues(apply(state, { type: "venueText", value: "Arena" })).venue).not.toBe(before.venue);
  });

  it("finds the part of a field the API refused", () => {
    const have = { court: "have" } as const;
    const later = { court: "find_later" } as const;
    expect(partOfField("venueId", have)).toBe("venue");
    expect(partOfField("customVenueName", have)).toBe("venue");
    expect(partOfField("day", have)).toBe("day");
    expect(partOfField("startTime", have)).toBe("start");
    expect(partOfField("lengthMinutes", have)).toBe("length");
    expect(partOfField("repeat", have)).toBe("repeat");
    expect(partOfField("publicPositionIds[0]", have)).toBe("join");
    expect(partOfField("candidateDays[1]", later)).toBe("days");
    expect(partOfField("timeWindowIds", later)).toBe("times");
    // A part that is not on screen cannot be marked, nor a field the form has no part for.
    expect(partOfField("candidateDays", have)).toBeNull();
    expect(partOfField("startTime", later)).toBeNull();
    expect(partOfField("sportId", have)).toBeNull();
  });

  it("keeps the hour when the minutes change, and starts from 19 when the minutes come first", () => {
    const fresh = initialState(reference, "football");
    expect(apply(fresh, { type: "minutes", minutes: "30" }).time).toBe("19:30");
    expect(apply(fresh, { type: "hour", hour: 7 }, { type: "minutes", minutes: "30" }).time).toBe("07:30");
    expect(apply(fresh, { type: "minutes", minutes: "30" }, { type: "hour", hour: 21 }).time).toBe("21:30");
  });

  it("for Find one later, needs at least one day and one time, and Anytime stands alone", () => {
    let state = apply(initialState(reference, "football"), { type: "court", court: "find_later" });
    expect(canCreate(state)).toBe(false);
    state = apply(
      state,
      { type: "toggleDay", date: "2026-12-12" },
      { type: "toggleDay", date: "2026-12-10" },
    );
    expect(state.days).toEqual(["2026-12-10", "2026-12-12"]);
    state = apply(
      state,
      { type: "toggleWindow", windowId: "evening" },
      { type: "toggleWindow", windowId: "morning" },
    );
    expect(state.windows).toEqual(["evening", "morning"]);
    expect(canCreate(state)).toBe(true);
    state = apply(state, { type: "toggleWindow", windowId: "anytime" });
    expect(state.windows).toEqual(["anytime"]);
    state = apply(state, { type: "toggleWindow", windowId: "midday" });
    expect(state.windows).toEqual(["midday"]);
  });
});

describe("the game sent to the API", () => {
  it("is for a group when one is chosen, and stops being one with Find one later or another sport", () => {
    let state = apply(kitGame(), { type: "group", groupId: "g1" });
    expect(toGameInput(reference, state).groupId).toBe("g1");
    expect(toGameInput(reference, apply(state, { type: "court", court: "find_later" })).groupId).toBeNull();
    state = apply(state, { type: "sport", sportId: "tennis" });
    expect(state.groupId).toBeNull();
  });

  it("matches the screenshot's game", () => {
    expect(toGameInput(reference, kitGame())).toEqual({
      sportId: "football",
      formatId: "6v6",
      positionsEnabled: true,
      levelId: "int",
      cityId: "cluj",
      venueId: "faget",
      customVenueName: null,
      court: "have",
      day: "2026-12-12",
      startTime: "19:00",
      candidateDays: [],
      timeWindowIds: [],
      lengthMinutes: 90,
      repeat: "once",
      openToEveryone: false,
      publicPositionIds: [],
      linkJoin: "instant",
      groupId: null,
      lateCancelHours: null,
      notes: null,
      organiserPositionId: "gk",
      namedPlayers: [
        { positionId: "def", name: "Vlad" },
        { positionId: "fwd", name: "Mara" },
      ],
    });
  });

  it("sends no positions when they are off", () => {
    const input = toGameInput(reference, apply(kitGame(), { type: "positions", on: false }));
    expect(input).toMatchObject({ positionsEnabled: false, organiserPositionId: null });
    expect(input.namedPlayers.map((p) => p.positionId)).toEqual([null, null]);
  });

  it("sends people you played with by their id", () => {
    const input = toGameInput(
      reference,
      apply(kitGame(), { type: "invite", userId: "u9", firstName: "Ioana" }),
    );
    expect(input.namedPlayers).toContainEqual({ positionId: "gk", userId: "u9" });
  });

  it("opens only the ticked positions that still have free spots", () => {
    let state = apply(kitGame(), { type: "openToEveryone", on: true }, { type: "toggleOpenRow", row: 2 });
    expect(freeSpots(reference, state)).toEqual([1, 3, 2, 3]);
    expect(toGameInput(reference, state)).toMatchObject({
      openToEveryone: true,
      publicPositionIds: ["gk", "def", "fwd"],
    });
    // Without positions, an empty list opens every spot.
    state = apply(state, { type: "positions", on: false });
    expect(toGameInput(reference, state)).toMatchObject({ openToEveryone: true, publicPositionIds: [] });
  });

  it("asks for the organiser's approval when Approve automatically is off", () => {
    const state = apply(kitGame(), { type: "linkJoin", linkJoin: "approval" });
    expect(toGameInput(reference, state).linkJoin).toBe("approval");
  });

  it("sends the candidate days and times for Find one later, and no venue, day or start", () => {
    const state = apply(
      kitGame(),
      { type: "court", court: "find_later" },
      { type: "toggleDay", date: "2026-12-11" },
      { type: "toggleWindow", windowId: "evening" },
    );
    expect(toGameInput(reference, state)).toMatchObject({
      court: "find_later",
      venueId: null,
      customVenueName: null,
      day: null,
      startTime: null,
      candidateDays: ["2026-12-11"],
      timeWindowIds: ["evening"],
    });
  });
});

describe("Cancelling is late (COURTAL-192)", () => {
  const ready = (changes: Partial<OrganiseState> = {}): OrganiseState => ({
    ...initialState(reference),
    venueId: "faget",
    venueText: "Făget Sport Arena",
    day: "2026-12-12",
    time: "19:00",
    ...changes,
  });

  it("has no late time by default", () => {
    expect(initialState(reference).lateCancelHours).toBeNull();
    expect(toGameInput(reference, ready()).lateCancelHours).toBeNull();
  });

  it("sends the hours picked", () => {
    const state = makeReducer(reference)(ready(), { type: "lateCancel", hours: 24 });
    expect(toGameInput(reference, state).lateCancelHours).toBe(24);
    expect(LATE_HOURS).toEqual([2, 6, 12, 24, 48]);
  });

  it("sends none for a group's game, or for a game without a time", () => {
    expect(toGameInput(reference, ready({ lateCancelHours: 6, groupId: "g" })).lateCancelHours).toBeNull();
    expect(
      toGameInput(reference, ready({ lateCancelHours: 6, court: "find_later" })).lateCancelHours,
    ).toBeNull();
  });

  it("puts a refusal of the late time on the Length part", () => {
    expect(partOfField("lateCancelHours", { court: "have" })).toBe("length");
  });
});

describe("hours that have passed (COURTAL-403)", () => {
  const now = { today: "2026-12-28", time: "10:15" };

  it("are only today's, up to now", () => {
    expect(hasPassed("2026-12-28", "10:00", now)).toBe(true);
    expect(hasPassed("2026-12-28", "10:15", now)).toBe(true);
    expect(hasPassed("2026-12-28", "10:30", now)).toBe(false);
    expect(hasPassed("2026-12-29", "06:00", now)).toBe(false);
    expect(hasPassed(null, "06:00", now)).toBe(false);
    expect(hasPassed("2026-12-28", "06:00", null)).toBe(false);
  });
});
