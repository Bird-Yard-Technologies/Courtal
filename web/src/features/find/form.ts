import type { components } from "@/lib/api/schema";
import type { LevelId, TimeWindowId } from "@/lib/reference";

export type MatchRequest = components["schemas"]["MatchRequest"];
export type MatchRequestInput = components["schemas"]["MatchRequestInput"];
export type DistanceKm = components["schemas"]["DistanceKm"];
type Me = components["schemas"]["Me"];

/** What the Find a match sheet shows, in the page's language. Built on the server by `findReference()`. */
export type FindReference = {
  sports: Array<{ id: string; label: string }>;
  levels: Array<{ id: LevelId; label: string }>;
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
  levelId: LevelId;
  cityId: string;
  distanceKm: DistanceKm;
  /**
   * Where the distance is measured from. The sheet never asks for the device's position, so a new request
   * has none; a request being edited keeps the one it came with (another client may have set it).
   */
  near: MatchRequestInput["near"];
  /** "Days you can play", as "YYYY-MM-DD" in Bucharest, sorted. */
  days: string[];
  /** The time tiles, used while "Per day" is off. */
  windows: TimeWindowId[];
  /** The "Per day" switch. */
  perDay: boolean;
  /** The hour grid: the start hours picked on each day, sorted. Kept while "Per day" is off. */
  hours: Record<string, number[]>;
};

/** The prototype's first choices: Intermediate, Cluj-Napoca, 5 km, no days or times yet. */
export const DEFAULTS = { levelId: "int" as LevelId, cityId: "cluj", distanceKm: 5 as DistanceKm };
export const DISTANCES: readonly DistanceKm[] = [3, 5, 10];

/**
 * What a new request starts from: the main sport, or the first sport when the main sport is "All"; the
 * level they play that sport at, when they set one; and their city.
 */
export function startFrom(
  reference: FindReference,
  me: Pick<Me, "mainSport" | "cityId" | "sports"> | undefined,
): { sportId?: string; levelId?: LevelId; cityId?: string } {
  const sportId = reference.sports.find((s) => s.id === me?.mainSport)?.id ?? reference.sports[0]?.id;
  const levelId = me?.sports.find((s) => s.sportId === sportId)?.levelId ?? undefined;
  return { sportId, levelId, cityId: me?.cityId };
}

/** A new request. `sportId` is the main sport, and `levelId` the level they play it at, when known. */
export function initialState(
  reference: FindReference,
  options: { sportId?: string; levelId?: LevelId; cityId?: string } = {},
): FindState {
  const sport = reference.sports.find((s) => s.id === options.sportId) ?? reference.sports[0];
  return {
    sportId: sport.id,
    levelId: reference.levels.some((l) => l.id === options.levelId) ? options.levelId! : DEFAULTS.levelId,
    cityId: reference.cities.some((c) => c.id === options.cityId) ? options.cityId! : DEFAULTS.cityId,
    distanceKm: DEFAULTS.distanceKm,
    near: null,
    days: [],
    windows: [],
    perDay: false,
    hours: {},
  };
}

const sorted = <T extends string | number>(values: Iterable<T>) =>
  [...new Set(values)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

/**
 * The level the picker shows for a sport: the one the player set for it, when the picker has it, otherwise
 * the default.
 */
export function ownLevelId(
  reference: Pick<FindReference, "levels">,
  me: Pick<Me, "sports"> | undefined,
  sportId: string,
): LevelId {
  const levelId = me?.sports.find((s) => s.sportId === sportId)?.levelId;
  return reference.levels.some((l) => l.id === levelId) ? levelId! : DEFAULTS.levelId;
}

/**
 * An open request, as the sheet shows it for editing. Days that have passed are left out, since a request
 * only covers today and the six days after it (`week`).
 *
 * A request no longer has a level of its own: matching uses the player's level (decision D7), and the
 * backend ignores the one the sheet sends. Until the picker goes (COURTAL-129) it shows `levelId`.
 */
export function fromRequest(
  request: MatchRequest,
  week: readonly string[],
  levelId: LevelId = DEFAULTS.levelId,
): FindState {
  const days = sorted(request.days.filter((day) => week.includes(day)));
  const hours: Record<string, number[]> = {};
  for (const entry of request.hoursByDay) {
    if (days.includes(entry.day)) hours[entry.day] = sorted(entry.hours);
  }
  return {
    sportId: request.sportId,
    levelId,
    cityId: request.cityId,
    distanceKm: request.distanceKm,
    near: request.near,
    days,
    windows: [...request.timeWindowIds],
    perDay: request.perDay,
    hours,
  };
}

/** One cell of the hour grid. */
export type Cell = { day: string; hour: number };

export type FindAction =
  | { type: "reset"; state: FindState }
  | { type: "sport"; sportId: string }
  | { type: "level"; levelId: LevelId }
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
      case "level":
        return { ...state, levelId: action.levelId };
      case "city":
        // A place in the city left behind is not "near you" in the new one.
        return action.cityId === state.cityId ? state : { ...state, cityId: action.cityId, near: null };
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
 * Whether Send request can be used: at least one day, and either a time tile, or with "Per day" on, at
 * least one hour on every picked day (the prototype's canSend).
 */
export function canSend(state: FindState, week: readonly string[]): boolean {
  const days = daysIn(state, week);
  if (!days.length) return false;
  return state.perDay ? days.every((day) => (state.hours[day] ?? []).length > 0) : state.windows.length > 0;
}

/**
 * The request body, as the contract describes it: time windows for every day, or the hours of each day,
 * never both. `near` is null for a new request: the website does not ask for the device's position
 * (decision D7 says what the distance is measured from then). An edited request sends back the one it
 * had, because saving replaces the whole request.
 */
export function toInput(
  reference: FindReference,
  state: FindState,
  week: readonly string[],
): MatchRequestInput {
  const days = daysIn(state, week);
  const order = reference.timeWindows.map((w) => w.id);
  return {
    sportId: state.sportId,
    levelId: state.levelId,
    cityId: state.cityId,
    distanceKm: state.distanceKm,
    near: state.near,
    days,
    perDay: state.perDay,
    timeWindowIds: state.perDay ? [] : order.filter((id) => state.windows.includes(id)),
    hoursByDay: state.perDay ? days.map((day) => ({ day, hours: sorted(state.hours[day] ?? []) })) : [],
  };
}
