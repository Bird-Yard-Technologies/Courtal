import type { components } from "@/lib/api/schema";
import { fieldRoot, type Missing } from "@/lib/form-steps";
import type { TimeWindowId } from "@/lib/reference";

export type MatchRequest = components["schemas"]["MatchRequest"];
export type MatchRequestInput = components["schemas"]["MatchRequestInput"];
export type DistanceKm = components["schemas"]["DistanceKm"];
type Me = components["schemas"]["Me"];

/** What the Find a match sheet shows, in the page's language. Built on the server by `findReference()`. */
export type FindReference = {
  sports: Array<{ id: string; label: string }>;
  /** The name of the Beginner level, for telling an unleveled player which games match them (D7). */
  beginner: string;
  cities: Array<{ id: string; label: string }>;
  timeWindows: Array<{ id: TimeWindowId; label: string; hours: string }>;
  /** The rows of the hour grid, 8 to 22: each is that hour to the next (the seed's `HOURS`). */
  hours: number[];
  /** The hours each time window covers (the seed's `WINDOW_HOURS`). */
  windowHours: Record<TimeWindowId, number[]>;
  /** Short weekday names, Monday first: "Thu", "Joi". */
  weekdays: string[];
};

export type FindState = {
  sportId: string;
  /** The city picked, or until then the player's own: `whereIn()` says which city is searched. */
  cityId: string;
  /** Whether the city was picked, or came with a request to edit. The device's city never replaces it. */
  cityPicked: boolean;
  distanceKm: DistanceKm;
  /** "Days you can play", as "YYYY-MM-DD" in Bucharest, sorted. */
  days: string[];
  /** The time tiles, used while "Per day" is off. */
  windows: TimeWindowId[];
  /** The "Per day" switch. */
  perDay: boolean;
  /** The hour grid: the start hours picked on each day, sorted. Kept while "Per day" is off. */
  hours: Record<string, number[]>;
};

/** The prototype's first choices: Cluj-Napoca, 5 km, no days or times yet. */
export const DEFAULTS = { cityId: "cluj", distanceKm: 5 as DistanceKm };
export const DISTANCES: readonly DistanceKm[] = [3, 5, 10];

/**
 * What a new request starts from: the main sport, or the first sport when the main sport is "All", and
 * their city.
 */
export function startFrom(
  reference: FindReference,
  me: Pick<Me, "mainSport" | "cityId"> | undefined,
): { sportId?: string; cityId?: string } {
  const sportId = reference.sports.find((s) => s.id === me?.mainSport)?.id ?? reference.sports[0]?.id;
  return { sportId, cityId: me?.cityId };
}

/**
 * Whether the player has no level for a sport (decisions D7 and D24): they show as unleveled, and only
 * Beginner games match them until they take the sport's survey. Unknown, so false, until `me` has loaded.
 */
export function isUnleveled(me: Pick<Me, "sports"> | undefined, sportId: string): boolean {
  if (!me) return false;
  return me.sports.find((s) => s.sportId === sportId)?.level == null;
}

/** A new request. `sportId` is the main sport. */
export function initialState(
  reference: FindReference,
  options: { sportId?: string; cityId?: string } = {},
): FindState {
  const sport = reference.sports.find((s) => s.id === options.sportId) ?? reference.sports[0];
  return {
    sportId: sport.id,
    // Any city of the places list (decision D5), not only the six of the seed.
    cityId: options.cityId || DEFAULTS.cityId,
    cityPicked: false,
    distanceKm: DEFAULTS.distanceKm,
    days: [],
    windows: [],
    perDay: false,
    hours: {},
  };
}

const sorted = <T extends string | number>(values: Iterable<T>) =>
  [...new Set(values)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

/**
 * An open request, as the sheet shows it for editing. Days that have passed are left out, since a request
 * only covers today and the six days after it (`week`).
 *
 * The request's own `level` and `near` are not kept: matching uses the player's level (decision D7), and
 * the device's location is asked for again each time the request is sent.
 */
export function fromRequest(request: MatchRequest, week: readonly string[]): FindState {
  const days = sorted(request.days.filter((day) => week.includes(day)));
  const hours: Record<string, number[]> = {};
  for (const entry of request.hoursByDay) {
    if (days.includes(entry.day)) hours[entry.day] = sorted(entry.hours);
  }
  return {
    sportId: request.sportId,
    cityId: request.cityId,
    cityPicked: true,
    distanceKm: request.distanceKm,
    days,
    windows: [...request.timeWindowIds],
    perDay: request.perDay,
    hours,
  };
}

/** Where the player is now: the device's location, and the city it is in. */
export type Here = { near: NonNullable<MatchRequestInput["near"]>; cityId: string };

/**
 * Where a request searches (decision D7): the city picked, else the city the player is in, else the
 * player's own. `near` is the location the distance is measured from. It is null when the player is not in
 * that city, or did not share where they are: the whole city is searched then.
 */
export function whereIn(
  state: Pick<FindState, "cityId" | "cityPicked">,
  here: Here | null,
): { cityId: string; near: MatchRequestInput["near"] } {
  const cityId = state.cityPicked ? state.cityId : (here?.cityId ?? state.cityId);
  return { cityId, near: here?.cityId === cityId ? here.near : null };
}

/** One cell of the hour grid. */
export type Cell = { day: string; hour: number };

export type FindAction =
  | { type: "reset"; state: FindState }
  | { type: "sport"; sportId: string }
  | { type: "city"; cityId: string }
  | { type: "distance"; distanceKm: DistanceKm }
  | { type: "toggleDay"; day: string }
  /** "Every day", or "Clear" once every day of `week` is picked. */
  | { type: "everyDay"; week: readonly string[] }
  | { type: "toggleWindow"; windowId: TimeWindowId }
  | { type: "perDay"; on: boolean }
  /**
   * Turns cells of the hour grid on or off, as a tap or a drag does. A drag passes `base`, the hours as
   * they were when it started, so cells it no longer covers go back to how they were.
   */
  | { type: "cells"; cells: Cell[]; on: boolean; base?: Record<string, number[]> }
  /** A tap on a day above the grid: the whole day, or none of it when it is all picked already. */
  | { type: "wholeDay"; day: string };

/** Whether every day of `week` is picked, so "Every day" reads "Clear". */
export function allDays(state: FindState, week: readonly string[]): boolean {
  return week.length > 0 && week.every((day) => state.days.includes(day));
}

/** Whether a day has every hour of the grid picked. */
export function wholeDay(reference: FindReference, state: FindState, day: string): boolean {
  const picked = state.hours[day] ?? [];
  return reference.hours.every((hour) => picked.includes(hour));
}

/** The hours the chosen time tiles cover, to start the grid with when "Per day" is turned on. */
function windowHoursOf(reference: FindReference, windows: readonly TimeWindowId[]): number[] {
  return sorted(windows.flatMap((id) => reference.windowHours[id] ?? []));
}

export function makeReducer(reference: FindReference) {
  return function reduce(state: FindState, action: FindAction): FindState {
    switch (action.type) {
      case "reset":
        return action.state;
      case "sport":
        return { ...state, sportId: action.sportId };
      case "city":
        return { ...state, cityId: action.cityId, cityPicked: true };
      case "distance":
        return { ...state, distanceKm: action.distanceKm };
      case "toggleDay": {
        const on = state.days.includes(action.day);
        const days = on ? state.days.filter((d) => d !== action.day) : sorted([...state.days, action.day]);
        const hours = { ...state.hours };
        // A day picked while the grid is showing starts with the hours of the chosen tiles, as the
        // days already there did when "Per day" was turned on.
        if (!on && state.perDay && !hours[action.day]?.length) {
          hours[action.day] = windowHoursOf(reference, state.windows);
        }
        return { ...state, days, hours };
      }
      case "everyDay": {
        if (allDays(state, action.week)) return { ...state, days: [] };
        const days = sorted([...action.week]);
        const hours = { ...state.hours };
        if (state.perDay) {
          for (const day of days) {
            if (!hours[day]?.length) hours[day] = windowHoursOf(reference, state.windows);
          }
        }
        return { ...state, days, hours };
      }
      case "toggleWindow": {
        // Anytime goes on its own; any other window turns Anytime off (the prototype's pickWin).
        if (action.windowId === "anytime") {
          return { ...state, windows: state.windows.includes("anytime") ? [] : ["anytime"] };
        }
        const rest = state.windows.filter((w) => w !== "anytime");
        const windows = rest.includes(action.windowId)
          ? rest.filter((w) => w !== action.windowId)
          : [...rest, action.windowId];
        return { ...state, windows };
      }
      case "perDay": {
        if (!action.on) return { ...state, perDay: false };
        // Each picked day with no hours yet starts with the hours of the chosen tiles (the prototype's
        // togglePerDay).
        const start = windowHoursOf(reference, state.windows);
        const hours = { ...state.hours };
        for (const day of state.days) {
          if (!hours[day]?.length) hours[day] = start;
        }
        return { ...state, perDay: true, hours };
      }
      case "cells": {
        const hours = { ...(action.base ?? state.hours) };
        for (const { day, hour } of action.cells) {
          if (!state.days.includes(day) || !reference.hours.includes(hour)) continue;
          const current = hours[day] ?? [];
          hours[day] = action.on ? sorted([...current, hour]) : current.filter((h) => h !== hour);
        }
        return { ...state, hours };
      }
      case "wholeDay": {
        if (!state.days.includes(action.day)) return state;
        const full = wholeDay(reference, state, action.day);
        return { ...state, hours: { ...state.hours, [action.day]: full ? [] : [...reference.hours] } };
      }
    }
  };
}

/** The picked days that are still in the coming week, in case the date changed with the sheet open. */
export function daysIn(state: FindState, week: readonly string[]): string[] {
  return state.days.filter((day) => week.includes(day));
}

/**
 * The parts of the form that can be incomplete or greyed out, in the sheet's order (COURTAL-130). Sport
 * and Where always have a value, so they are not among them.
 */
export const FIND_PARTS = ["days", "times", "distance"] as const;
export type FindPart = (typeof FIND_PARTS)[number];

/** What a part still needs: a day, a time tile, or with "Per day" on, an hour on every picked day. */
export type FindNeed = "days" | "times" | "hours";

/**
 * What is missing before the request can be sent: at least one day, and either a time tile, or with "Per
 * day" on, at least one hour on every picked day (the prototype's canSend). Distance always has a value.
 */
export function missingIn(state: FindState, week: readonly string[]): Missing<FindPart, FindNeed> {
  const days = daysIn(state, week);
  const missing: Missing<FindPart, FindNeed> = {};
  if (!days.length) missing.days = "days";
  if (state.perDay) {
    if (!days.length || !days.every((day) => (state.hours[day] ?? []).length > 0)) missing.times = "hours";
  } else if (!state.windows.length) {
    missing.times = "times";
  }
  return missing;
}

/** Whether the request is complete and can be sent. */
export function canSend(state: FindState, week: readonly string[]): boolean {
  return Object.keys(missingIn(state, week)).length === 0;
}

/** Each part's value as text, to tell when a part the API refused has been changed. */
export function partValues(state: FindState, week: readonly string[]): Record<FindPart, string> {
  const days = daysIn(state, week);
  return {
    days: days.join(),
    times: JSON.stringify(state.perDay ? days.map((day) => state.hours[day] ?? []) : state.windows),
    distance: String(state.distanceKm),
  };
}

/** The part a field of the request belongs to, for a 400 from the API that names it. */
export function partOfField(field: string): FindPart | null {
  switch (fieldRoot(field)) {
    case "days":
      return "days";
    case "timeWindowIds":
    case "hoursByDay":
    case "perDay":
      return "times";
    case "distanceKm":
      return "distance";
    default:
      return null;
  }
}

/**
 * The request body, as the contract describes it: time windows for every day, or the hours of each day,
 * never both. `where` is what `whereIn()` found: without `near` the distance is not used, and games match
 * on the city. No level is sent: matching uses the player's own.
 */
export function toInput(
  reference: FindReference,
  state: FindState,
  week: readonly string[],
  where: ReturnType<typeof whereIn>,
): MatchRequestInput {
  const days = daysIn(state, week);
  const order = reference.timeWindows.map((w) => w.id);
  return {
    sportId: state.sportId,
    cityId: where.cityId,
    distanceKm: state.distanceKm,
    near: where.near,
    days,
    perDay: state.perDay,
    timeWindowIds: state.perDay ? [] : order.filter((id) => state.windows.includes(id)),
    hoursByDay: state.perDay ? days.map((day) => ({ day, hours: sorted(state.hours[day] ?? []) })) : [],
  };
}
