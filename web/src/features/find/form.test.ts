import { describe, expect, it } from "vitest";

import { cellsBetween, decide, distanceTo, edgeScroll, GAP_REACH } from "./drag";
import {
  allDays,
  canSend,
  fromRequest,
  ownLevelId,
  initialState,
  makeReducer,
  startFrom,
  toInput,
  wholeDay,
  type FindAction,
  type FindState,
  type MatchRequest,
} from "./form";
import { findReference } from "./reference";

const reference = findReference("en");
const reduce = makeReducer(reference);
const apply = (state: FindState, ...actions: FindAction[]) => actions.reduce(reduce, state);

/** Thursday 10 to Wednesday 16 December 2026. */
const WEEK = [
  "2026-12-10",
  "2026-12-11",
  "2026-12-12",
  "2026-12-13",
  "2026-12-14",
  "2026-12-15",
  "2026-12-16",
];
const THU = WEEK[0];
const SAT = WEEK[2];

describe("the reference data", () => {
  it("comes from the seed: the hours 8 to 22, the windows and their hours, Monday first", () => {
    expect(reference.hours).toEqual([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]);
    expect(reference.timeWindows.map((w) => [w.id, w.label, w.hours])).toEqual([
      ["anytime", "Anytime", "Any hour"],
      ["morning", "Morning", "08-12"],
      ["midday", "Midday", "12-16"],
      ["afternoon", "Afternoon", "16-19"],
      ["evening", "Evening", "19-23"],
    ]);
    expect(reference.windowHours.evening).toEqual([19, 20, 21, 22]);
    expect(reference.weekdays[0]).toBe("Mon");
    expect(findReference("ro").levels.map((l) => l.label)).toEqual(["Începător", "Mediu", "Avansat"]);
  });
});

describe("a new request", () => {
  it("starts from the main sport and its level, Cluj-Napoca and 5 km, with no days or times", () => {
    expect(initialState(reference, { sportId: "padel", levelId: "adv" })).toEqual({
      sportId: "padel",
      levelId: "adv",
      cityId: "cluj",
      distanceKm: 5,
      near: null,
      days: [],
      windows: [],
      perDay: false,
      hours: {},
    });
  });

  it("takes the sport, the level they play it at and the city from the user", () => {
    const me = {
      mainSport: "football",
      cityId: "bv",
      sports: [
        { sportId: "tennis", levelId: "adv" as const, preferredPositionId: null },
        { sportId: "football", levelId: "beg" as const, preferredPositionId: null },
      ],
    };
    expect(startFrom(reference, me)).toEqual({ sportId: "football", levelId: "beg", cityId: "bv" });
    // No level set for the main sport (decision D3): the default level is used.
    expect(startFrom(reference, { ...me, mainSport: "padel" })).toMatchObject({
      sportId: "padel",
      levelId: undefined,
    });
  });

  it('starts on the first sport, at the level they play it at, when the main sport is "All"', () => {
    const me = {
      mainSport: "all",
      cityId: "cluj",
      sports: [{ sportId: "tennis", levelId: "adv" as const, preferredPositionId: null }],
    };
    expect(startFrom(reference, me)).toEqual({ sportId: "tennis", levelId: "adv", cityId: "cluj" });
    expect(initialState(reference, startFrom(reference, me))).toMatchObject({
      sportId: "tennis",
      levelId: "adv",
    });
    // Before the user has loaded.
    expect(startFrom(reference, undefined)).toEqual({
      sportId: "tennis",
      levelId: undefined,
      cityId: undefined,
    });
  });

  it("falls back to the first sport, Intermediate and Cluj-Napoca for unknown values", () => {
    expect(initialState(reference, { sportId: "chess", cityId: "paris" })).toMatchObject({
      sportId: "tennis",
      levelId: "int",
      cityId: "cluj",
    });
  });

  it("cannot be sent until it has days and a time", () => {
    let state = initialState(reference);
    expect(canSend(state, WEEK)).toBe(false);
    state = apply(state, { type: "toggleDay", day: SAT });
    expect(canSend(state, WEEK)).toBe(false);
    state = apply(state, { type: "toggleWindow", windowId: "evening" });
    expect(canSend(state, WEEK)).toBe(true);
    state = apply(state, { type: "toggleDay", day: SAT });
    expect(canSend(state, WEEK)).toBe(false);
  });

  it("leaves out days that are no longer in the coming week", () => {
    const state = apply(
      initialState(reference),
      { type: "toggleDay", day: "2026-12-09" },
      { type: "toggleWindow", windowId: "morning" },
    );
    expect(canSend(state, WEEK)).toBe(false);
  });
});

describe("days", () => {
  it("keeps the days in date order", () => {
    const state = apply(
      initialState(reference),
      { type: "toggleDay", day: SAT },
      { type: "toggleDay", day: THU },
    );
    expect(state.days).toEqual([THU, SAT]);
  });

  it('"Every day" picks the whole week, then reads "Clear" and empties it', () => {
    let state = apply(initialState(reference), { type: "toggleDay", day: SAT });
    expect(allDays(state, WEEK)).toBe(false);
    state = apply(state, { type: "everyDay", week: WEEK });
    expect(state.days).toEqual(WEEK);
    expect(allDays(state, WEEK)).toBe(true);
    state = apply(state, { type: "everyDay", week: WEEK });
    expect(state.days).toEqual([]);
  });
});

describe("time tiles", () => {
  it("Anytime goes on its own, and any other window turns it off", () => {
    let state = apply(
      initialState(reference),
      { type: "toggleWindow", windowId: "morning" },
      { type: "toggleWindow", windowId: "evening" },
    );
    expect(state.windows).toEqual(["morning", "evening"]);
    state = apply(state, { type: "toggleWindow", windowId: "anytime" });
    expect(state.windows).toEqual(["anytime"]);
    state = apply(state, { type: "toggleWindow", windowId: "midday" });
    expect(state.windows).toEqual(["midday"]);
    state = apply(state, { type: "toggleWindow", windowId: "midday" });
    expect(state.windows).toEqual([]);
  });
});

describe("per day", () => {
  it("starts each picked day with the hours of the chosen tiles", () => {
    const state = apply(
      initialState(reference),
      { type: "toggleDay", day: THU },
      { type: "toggleWindow", windowId: "afternoon" },
      { type: "toggleWindow", windowId: "evening" },
      { type: "perDay", on: true },
      { type: "toggleDay", day: SAT },
    );
    expect(state.hours[THU]).toEqual([16, 17, 18, 19, 20, 21, 22]);
    expect(state.hours[SAT]).toEqual([16, 17, 18, 19, 20, 21, 22]);
  });

  it("needs at least one hour on every picked day", () => {
    let state = apply(
      initialState(reference),
      { type: "toggleDay", day: THU },
      { type: "toggleDay", day: SAT },
      { type: "perDay", on: true },
    );
    expect(state.hours).toEqual({ [THU]: [], [SAT]: [] });
    expect(canSend(state, WEEK)).toBe(false);
    state = apply(state, { type: "cells", cells: [{ day: THU, hour: 18 }], on: true });
    expect(canSend(state, WEEK)).toBe(false);
    state = apply(state, { type: "cells", cells: [{ day: SAT, hour: 9 }], on: true });
    expect(canSend(state, WEEK)).toBe(true);
  });

  it("turns cells on and off, ignoring days not picked and hours not in the grid", () => {
    let state = apply(initialState(reference), { type: "toggleDay", day: THU }, { type: "perDay", on: true });
    state = apply(state, {
      type: "cells",
      cells: [
        { day: THU, hour: 20 },
        { day: THU, hour: 18 },
        { day: THU, hour: 23 },
        { day: SAT, hour: 18 },
      ],
      on: true,
    });
    expect(state.hours).toEqual({ [THU]: [18, 20] });
    state = apply(state, { type: "cells", cells: [{ day: THU, hour: 20 }], on: false });
    expect(state.hours[THU]).toEqual([18]);
  });

  it("while dragging, starts from the hours as they were, so cells left behind go back", () => {
    let state = apply(
      initialState(reference),
      { type: "toggleDay", day: THU },
      { type: "perDay", on: true },
      { type: "cells", cells: [{ day: THU, hour: 20 }], on: true },
    );
    const base = state.hours;
    state = apply(state, {
      type: "cells",
      cells: [18, 19, 20, 21].map((hour) => ({ day: THU, hour })),
      on: false,
      base,
    });
    expect(state.hours[THU]).toEqual([]);
    state = apply(state, { type: "cells", cells: [{ day: THU, hour: 18 }], on: false, base });
    expect(state.hours[THU]).toEqual([20]);
  });

  it("a tap on a day picks all of it, and a second tap none", () => {
    let state = apply(initialState(reference), { type: "toggleDay", day: THU }, { type: "perDay", on: true });
    state = apply(state, { type: "wholeDay", day: THU });
    expect(wholeDay(reference, state, THU)).toBe(true);
    expect(state.hours[THU]).toEqual(reference.hours);
    state = apply(state, { type: "wholeDay", day: THU });
    expect(state.hours[THU]).toEqual([]);
  });

  it("keeps the hours while switched off, and uses the tiles then", () => {
    let state = apply(
      initialState(reference),
      { type: "toggleDay", day: THU },
      { type: "perDay", on: true },
      { type: "cells", cells: [{ day: THU, hour: 9 }], on: true },
      { type: "perDay", on: false },
    );
    expect(canSend(state, WEEK)).toBe(false);
    state = apply(state, { type: "perDay", on: true });
    expect(state.hours[THU]).toEqual([9]);
  });
});

describe("the request body", () => {
  it("sends time windows for every day, in the seed's order", () => {
    const state = apply(
      initialState(reference, { sportId: "tennis" }),
      { type: "toggleDay", day: SAT },
      { type: "toggleDay", day: THU },
      { type: "toggleWindow", windowId: "evening" },
      { type: "toggleWindow", windowId: "morning" },
      { type: "distance", distanceKm: 10 },
    );
    expect(toInput(reference, state, WEEK)).toEqual({
      sportId: "tennis",
      levelId: "int",
      cityId: "cluj",
      distanceKm: 10,
      near: null,
      days: [THU, SAT],
      perDay: false,
      timeWindowIds: ["morning", "evening"],
      hoursByDay: [],
    });
  });

  it("sends the hours of each day with Per day on, and no windows", () => {
    const state = apply(
      initialState(reference),
      { type: "toggleWindow", windowId: "evening" },
      { type: "toggleDay", day: THU },
      { type: "toggleDay", day: SAT },
      { type: "perDay", on: true },
      { type: "cells", cells: [{ day: SAT, hour: 19 }], on: false },
      { type: "cells", cells: [{ day: SAT, hour: 9 }], on: true },
    );
    expect(toInput(reference, state, WEEK)).toMatchObject({
      days: [THU, SAT],
      perDay: true,
      timeWindowIds: [],
      hoursByDay: [
        { day: THU, hours: [19, 20, 21, 22] },
        { day: SAT, hours: [9, 20, 21, 22] },
      ],
    });
  });
});

describe("editing a request", () => {
  const request: MatchRequest = {
    id: "5d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
    status: "open",
    sportId: "padel",
    level: null,
    cityId: "cluj",
    distanceKm: 3,
    near: null,
    days: ["2026-12-09", SAT, THU],
    perDay: true,
    timeWindowIds: [],
    hoursByDay: [
      { day: "2026-12-09", hours: [10] },
      { day: SAT, hours: [21, 9] },
      { day: THU, hours: [18] },
    ],
    matchCount: 0,
    createdAt: "2026-12-08T10:00:00Z",
    updatedAt: "2026-12-08T10:00:00Z",
  };

  it("fills the form, leaving out days that have passed", () => {
    expect(fromRequest(request, WEEK, "beg")).toEqual({
      sportId: "padel",
      levelId: "beg",
      cityId: "cluj",
      distanceKm: 3,
      near: null,
      days: [THU, SAT],
      windows: [],
      perDay: true,
      hours: { [THU]: [18], [SAT]: [9, 21] },
    });
  });

  it("shows the default level when none is given: a request has no level of its own (decision D7)", () => {
    expect(fromRequest(request, WEEK).levelId).toBe("int");
    expect(fromRequest({ ...request, level: 3.4 }, WEEK).levelId).toBe("int");
  });

  it("takes the picker's level from what the player set for the sport, when the picker has it", () => {
    const sport = (sportId: string, levelId: "beg" | "int" | "adv" | "elite" | null) => ({
      sportId,
      levelId,
      preferredPositionId: null,
    });
    const me = { sports: [sport("padel", "adv"), sport("tennis", null), sport("football", "elite")] };
    expect(ownLevelId(reference, me, "padel")).toBe("adv");
    expect(ownLevelId(reference, me, "tennis")).toBe("int");
    expect(ownLevelId(reference, me, "volleyball")).toBe("int");
    expect(ownLevelId(reference, undefined, "padel")).toBe("int");
    // Elite is in the contract but not yet in the reference data the picker shows.
    expect(ownLevelId(reference, me, "football")).toBe("int");
  });

  it("keeps the place the distance is measured from, because saving replaces the whole request", () => {
    const near = { lat: 46.7712, lng: 23.6236 };
    const state = fromRequest({ ...request, near }, WEEK);
    expect(state.near).toEqual(near);
    expect(toInput(reference, apply(state, { type: "distance", distanceKm: 10 }), WEEK).near).toEqual(near);
    // The same city picked again changes nothing; another city has no "near you" yet.
    expect(apply(state, { type: "city", cityId: "cluj" }).near).toEqual(near);
    expect(toInput(reference, apply(state, { type: "city", cityId: "bv" }), WEEK).near).toBeNull();
  });
});

describe("dragging across the grid", () => {
  const days = [THU, SAT];
  const hours = reference.hours;

  it("fills the rectangle between two cells, so a fast drag skips none", () => {
    expect(cellsBetween({ day: THU, hour: 18 }, { day: THU, hour: 21 }, days, hours)).toEqual([
      { day: THU, hour: 18 },
      { day: THU, hour: 19 },
      { day: THU, hour: 20 },
      { day: THU, hour: 21 },
    ]);
    expect(cellsBetween({ day: SAT, hour: 9 }, { day: THU, hour: 8 }, days, hours)).toHaveLength(4);
  });

  it("reads a finger's drag as sideways (select) or up and down (scroll) once it has moved", () => {
    expect(decide(3, 2)).toBeNull();
    expect(decide(12, 4)).toBe("select");
    expect(decide(-12, 4)).toBe("select");
    expect(decide(4, 12)).toBe("scroll");
  });

  it("measures how far a finger is from a cell, so the gap between two cells goes to the nearest", () => {
    const upper = { left: 100, top: 100, right: 144, bottom: 144 };
    const lower = { left: 100, top: 148, right: 144, bottom: 192 };
    expect(distanceTo(upper, 120, 120)).toBe(0);
    // In the 4 px between them, nearer the lower one.
    expect(distanceTo(upper, 120, 147)).toBe(3);
    expect(distanceTo(lower, 120, 147)).toBe(1);
    expect(distanceTo(lower, 120, 147)).toBeLessThanOrEqual(GAP_REACH);
    // Off a corner, and well outside the grid.
    expect(distanceTo(upper, 147, 148)).toBe(5);
    expect(distanceTo(upper, 60, 120)).toBeGreaterThan(GAP_REACH);
  });

  it("scrolls near the edges while selecting, faster closer to the edge", () => {
    expect(edgeScroll(400, 100, 700)).toBe(0);
    expect(edgeScroll(690, 100, 700)).toBeGreaterThan(edgeScroll(660, 100, 700));
    expect(edgeScroll(105, 100, 700)).toBeLessThan(0);
  });
});
