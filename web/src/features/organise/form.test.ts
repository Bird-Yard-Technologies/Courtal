import { describe, expect, it } from "vitest";

import { organiseReference } from "@/lib/reference/seed";

import {
  canCreate,
  filledCount,
  freeSpots,
  initialState,
  makeReducer,
  rowsOf,
  toGameInput,
  type Action,
  type OrganiseState,
} from "./form";

const reference = organiseReference("en");
const reduce = makeReducer(reference);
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

  it("starts on the first sport when the user has no main sport, and in Cluj-Napoca for an unknown city", () => {
    const state = initialState(reference, undefined, "nowhere");
    expect(state.sportId).toBe("tennis");
    expect(state.formatId).toBe("doubles");
    expect(state.cityId).toBe("cluj");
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

  it("empties the spots when the sport or format changes", () => {
    const state = apply(kitGame(), { type: "format", formatId: "5v5" });
    expect(state.slots).toEqual([[{ kind: "you" }], [], []]);
    const tennis = apply(kitGame(), { type: "sport", sportId: "tennis" });
    expect(tennis).toMatchObject({ formatId: "doubles", venueId: null, slots: [[{ kind: "you" }]] });
  });
});

describe("where and when", () => {
  it("offers the city's venues that host the sport, and a typed name elsewhere", () => {
    const cluj = kitGame();
    expect(canCreate(reference, cluj)).toBe(true);

    const bucharest = apply(cluj, { type: "city", cityId: "buc" });
    expect(bucharest.venueId).toBeNull();
    expect(canCreate(reference, bucharest)).toBe(false);
    const typed = apply(bucharest, { type: "venueText", value: "  Arena Nord " });
    expect(canCreate(reference, typed)).toBe(true);
    expect(toGameInput(reference, typed)).toMatchObject({ venueId: null, customVenueName: "Arena Nord" });
  });

  it("needs a venue, a day and a start time before Create game", () => {
    const state = kitGame();
    expect(canCreate(reference, { ...state, day: null })).toBe(false);
    expect(canCreate(reference, { ...state, time: null })).toBe(false);
    expect(canCreate(reference, { ...state, venueId: null })).toBe(false);
  });

  it("keeps the hour when the minutes change, and starts from 19 when the minutes come first", () => {
    const fresh = initialState(reference, "football");
    expect(apply(fresh, { type: "minutes", minutes: "30" }).time).toBe("19:30");
    expect(apply(fresh, { type: "hour", hour: 7 }, { type: "minutes", minutes: "30" }).time).toBe("07:30");
    expect(apply(fresh, { type: "minutes", minutes: "30" }, { type: "hour", hour: 21 }).time).toBe("21:30");
  });

  it("for Find one later, needs at least one day and one time, and Anytime stands alone", () => {
    let state = apply(initialState(reference, "football"), { type: "court", court: "find_later" });
    expect(canCreate(reference, state)).toBe(false);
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
    expect(canCreate(reference, state)).toBe(true);
    state = apply(state, { type: "toggleWindow", windowId: "anytime" });
    expect(state.windows).toEqual(["anytime"]);
    state = apply(state, { type: "toggleWindow", windowId: "midday" });
    expect(state.windows).toEqual(["midday"]);
  });
});

describe("the game sent to the API", () => {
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
