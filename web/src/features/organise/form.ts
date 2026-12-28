import type { components } from "@/lib/api/schema";
import { bucharestDate, bucharestTime } from "@/lib/dates";
import { fieldRoot, type Missing } from "@/lib/form-steps";
import type { Format, LevelId, OrganiseReference, Sport, TimeWindowId } from "@/lib/reference";

export type GameInput = components["schemas"]["GameInput"];
export type CourtStatus = components["schemas"]["CourtStatus"];
export type Repeat = components["schemas"]["Repeat"];
export type LinkJoin = components["schemas"]["LinkJoin"];
export type LengthMinutes = GameInput["lengthMinutes"];
export type LateCancelHours = components["schemas"]["LateCancelHours"];

/** "Cancelling is late" (COURTAL-192): how many hours before the start leaving counts as late. */
export const LATE_HOURS: readonly LateCancelHours[] = [2, 6, 12, 24, 48];

/** Someone in a spot: the organiser, a friend added by name, or someone from "people you played with". */
export type Spot =
  | { kind: "you" }
  | { kind: "name"; name: string }
  | { kind: "friend"; userId: string; firstName: string }
  /** Someone who joined by themselves, in an edited game: their spot is theirs, whatever the edit changes. */
  | { kind: "joined"; userId: string | null; firstName: string; positionId: string | null };

/** One row of "Players". `positionId` is null for the single row of a game without positions. */
export type Row = { positionId: string | null; labelId: string; total: number };

/** The example in the empty notes, one that fits the sport (COURTAL-386). */
export function notesExampleOf(sportId: string): "notesExample" | "notesExampleRacket" | "notesExampleTeam" {
  if (sportId === "football") return "notesExample";
  return sportId === "tennis" || sportId === "padel" ? "notesExampleRacket" : "notesExampleTeam";
}

export type OrganiseState = {
  sportId: string;
  formatId: string;
  /** "Play with positions". Only used by formats with more than one position. */
  positionsOn: boolean;
  levelId: LevelId;
  /** The people in each row of "Players", in the order of `rowsOf()`. */
  slots: Spot[][];
  /** The row whose name field is open, after a tap on +. */
  adding: number | null;
  draft: string;
  cityId: string;
  /** The venue chosen from the search, or null for a place that was typed. */
  venueId: string | null;
  /** The chosen venue's city and sports, when known: it stays only while the form fits them. */
  venueFacts: VenueFacts | null;
  /** What the venue search field holds: the chosen venue's full name, or what was typed. */
  venueText: string;
  court: CourtStatus;
  /** "I have a court": the day, "YYYY-MM-DD", and the start, "19:00". */
  day: string | null;
  time: string | null;
  lengthMinutes: LengthMinutes;
  repeat: Repeat;
  /** "Find one later": the days and time windows players pick from. */
  days: string[];
  windows: TimeWindowId[];
  openToEveryone: boolean;
  /** Rows of "Open these spots" the organiser unticked. Every row with free spots starts ticked. */
  closedRows: number[];
  /** Rows of the edited game that strangers may ask for: they stay so while full, for when a spot frees up. */
  openedRows: number[];
  /** The players of the other formats tried in this form: going back to one brings them back. */
  kept: Record<string, Pick<OrganiseState, "slots" | "closedRows" | "openedRows">>;
  /** Those you added for whom the chosen format has no room. The form names them: nobody goes unseen (COURTAL-430). */
  leftOut: Spot[];
  /** How people with the invite link join (D2). Starts on "join straight away" (team answer, 2026-12-09). */
  linkJoin: LinkJoin;
  /** "For a group" (COURTAL-161): one of my groups of the game's sport, whose members sign up. */
  groupId: string | null;
  /** "Cancelling is late" (COURTAL-192), for a game outside a group with a court; none by default. */
  lateCancelHours: LateCancelHours | null;
  /** "Notes for players" (COURTAL-214), in the organiser's own words; empty for none. */
  notes: string;
  /** Whether the court is booked with the game, at a venue that takes bookings in Courtal (see court.ts). */
  bookCourt: boolean;
};

/** The organiser's first choices, from the prototype: Intermediate, I have a court, 90 minutes, once. */
export const DEFAULTS = {
  levelId: "int" as LevelId,
  cityId: "cluj",
  lengthMinutes: 90 as LengthMinutes,
  linkJoin: "instant" as LinkJoin,
};

/** The start hours: every hour from 06:00 to 23:00. */
export const HOURS = Array.from({ length: 18 }, (_, i) => i + 6);
export const LENGTHS: readonly LengthMinutes[] = [60, 90, 120];
export const REPEATS: readonly Repeat[] = ["once", "weekly", "biweekly"];

export function sportOf(reference: OrganiseReference, sportId: string): Sport {
  return reference.sports.find((sport) => sport.id === sportId) ?? reference.sports[0];
}

export function formatOf(
  reference: OrganiseReference,
  state: Pick<OrganiseState, "sportId" | "formatId">,
): Format {
  const sport = sportOf(reference, state.sportId);
  return sport.formats.find((format) => format.id === state.formatId) ?? sport.formats[0];
}

/** Whether the format has named positions, so "Play with positions" is shown. */
export function hasPositionChoice(format: Format): boolean {
  return format.positions.length > 1;
}

/** Whether the game is played with positions, as the API's `positionsEnabled`. */
export function positionsEnabled(reference: OrganiseReference, state: OrganiseState): boolean {
  return hasPositionChoice(formatOf(reference, state)) && state.positionsOn;
}

/** The rows of "Players": one per position, or a single "Players" row with every spot. */
export function rowsOf(
  reference: OrganiseReference,
  state: Pick<OrganiseState, "sportId" | "formatId" | "positionsOn">,
): Row[] {
  const format = formatOf(reference, state);
  if (hasPositionChoice(format) && state.positionsOn) {
    return format.positions.map((p) => ({ positionId: p.id, labelId: p.id, total: p.count }));
  }
  const total = format.positions.reduce((sum, p) => sum + p.count, 0);
  return [{ positionId: null, labelId: "player", total }];
}

function emptySlots(rows: Row[]): Spot[][] {
  return rows.map((_, i) => (i === 0 ? [{ kind: "you" }] : []));
}

/**
 * The same people in other rows: you first, then those who joined, then those you added, each at their position when
 * it is there. `before` is the rows they were in.
 */
function placed(rows: Row[], people: readonly Spot[], before: { rows: Row[]; slots: Spot[][] }): Spot[][] {
  const slots = emptySlots(rows);
  const positionOf = (spot: Spot) =>
    spot.kind === "joined"
      ? spot.positionId
      : before.rows[before.slots.findIndex((row) => row.includes(spot))]?.positionId;
  const free = (i: number) => i >= 0 && slots[i].length < rows[i].total;
  const joined = people.filter((spot) => spot.kind === "joined");
  const others = people.filter((spot) => spot.kind !== "joined" && spot.kind !== "you");
  for (const spot of [...joined, ...others]) {
    const own = rows.findIndex((row) => row.positionId === positionOf(spot));
    const row = free(own) ? own : rows.findIndex((_, i) => free(i));
    if (row >= 0) slots[row].push(spot);
  }
  return slots;
}

/** The rows and players of `next`, a form with another sport, format or positions: everyone of `state` who fits. */
function withPlayersOf(
  reference: OrganiseReference,
  state: OrganiseState,
  next: OrganiseState,
): OrganiseState {
  const people = [...state.slots.flat(), ...state.leftOut];
  const before = { rows: rowsOf(reference, state), slots: state.slots };
  return leavingOut(people, { ...next, slots: placed(rowsOf(reference, next), people, before) });
}

/** Notes which of `people` have no spot in `state`. Those who joined by themselves are the server's to refuse. */
function leavingOut(people: readonly Spot[], state: OrganiseState): OrganiseState {
  const there = state.slots.flat();
  const added = people.filter((spot) => spot.kind === "name" || spot.kind === "friend");
  return { ...state, leftOut: added.filter((spot) => !there.some((one) => samePerson(one, spot))) };
}

/** A new form. `sportId` is the user's main sport when they have one. */
export function initialState(reference: OrganiseReference, sportId?: string, cityId?: string): OrganiseState {
  const sport = sportOf(reference, sportId ?? reference.sports[0].id);
  const base = { sportId: sport.id, formatId: sport.defaultFormatId, positionsOn: true };
  return {
    ...base,
    levelId: DEFAULTS.levelId,
    slots: emptySlots(rowsOf(reference, base)),
    adding: null,
    draft: "",
    leftOut: [],
    // Any city of the places list (decision D5), not only the six of the seed.
    cityId: cityId || DEFAULTS.cityId,
    venueId: null,
    venueFacts: null,
    venueText: "",
    court: "have",
    day: null,
    time: null,
    lengthMinutes: DEFAULTS.lengthMinutes,
    repeat: "once",
    days: [],
    windows: [],
    openToEveryone: false,
    closedRows: [],
    openedRows: [],
    kept: {},
    linkJoin: DEFAULTS.linkJoin,
    groupId: null,
    lateCancelHours: null,
    notes: "",
    bookCourt: true,
  };
}

/** The venue's name, chosen from the search or typed, or null when there is none yet. */
export function venueName(state: Pick<OrganiseState, "venueText">): string | null {
  return state.venueText.trim() || null;
}

/**
 * The venue after the sport or the city changed. A chosen venue stays only if it hosts the sport in the
 * city; a typed place stays as typed.
 */
function venueAfter(
  reference: OrganiseReference,
  state: OrganiseState,
  next: Pick<OrganiseState, "sportId" | "cityId">,
): Pick<OrganiseState, "venueId" | "venueFacts" | "venueText"> {
  if (state.venueId === null) return { venueId: null, venueFacts: null, venueText: state.venueText };
  const venue = state.venueFacts ?? factsOf(reference, state.venueId);
  return venue && venue.cityId === next.cityId && hosts(venue, next.sportId)
    ? { venueId: state.venueId, venueFacts: state.venueFacts, venueText: state.venueText }
    : { venueId: null, venueFacts: null, venueText: "" };
}

/** What the form must know of a venue that is not in the seed: one from the search or the Courts tab (D5). */
export type VenueFacts = { name: string; cityId: string; sportIds: readonly string[] };

/** A venue of the seed, which the website has without asking. */
export function factsOf(reference: OrganiseReference, venueId: string): VenueFacts | null {
  const venue = reference.venues.find((v) => v.id === venueId);
  return venue ? { name: venue.name, cityId: venue.cityId, sportIds: venue.sports } : null;
}

/** Whether a game of the sport can be there. A venue whose sports are not filled in yet takes any. */
function hosts(venue: VenueFacts, sportId: string): boolean {
  return !venue.sportIds.length || venue.sportIds.includes(sportId);
}

export function filledCount(state: OrganiseState): number {
  return state.slots.reduce((sum, row) => sum + row.length, 0);
}

/** The first row with a free spot, or -1 when the game is full. */
export function firstFreeRow(reference: OrganiseReference, state: OrganiseState): number {
  const rows = rowsOf(reference, state);
  return rows.findIndex((row, i) => (state.slots[i]?.length ?? 0) < row.total);
}

/** Free spots per row, for "Open these spots". */
export function freeSpots(reference: OrganiseReference, state: OrganiseState): number[] {
  return rowsOf(reference, state).map((row, i) => row.total - (state.slots[i]?.length ?? 0));
}

/**
 * The parts of the form that can be incomplete or greyed out (COURTAL-130). Everything above them, from
 * Sport to Court, always has a value.
 */
export type OrganisePart =
  | "venue"
  | "day"
  | "start"
  | "length"
  | "repeat"
  | "days"
  | "times"
  | "join"
  /** Optional, so never missing: in the list for what the API says about it. */
  | "notes";

/** The longest note the API takes (decision D29, Q8). */
export const MAX_NOTES = 200;

/**
 * The parts on screen, in the sheet's order: with a court, the venue, the day, the start, the length and
 * how it repeats; with "Find one later", days and times. Who can join comes last. A game of a series
 * cannot change how it repeats.
 */
export function partsOf(state: Pick<OrganiseState, "court">, inSeries = false): OrganisePart[] {
  if (state.court === "find_later") return ["days", "times", "join", "notes"];
  return inSeries
    ? ["venue", "day", "start", "length", "join", "notes"]
    : ["venue", "day", "start", "length", "repeat", "join", "notes"];
}

/**
 * What is missing before the game can be created: a venue, a day and a start time, or for "Find one
 * later" at least one day and one time. Length, Repeat and Who can join always have a value.
 */
export function missingIn(state: OrganiseState): Missing<OrganisePart, true> {
  const missing: Missing<OrganisePart, true> = {};
  if (state.court === "find_later") {
    if (!state.days.length) missing.days = true;
    if (!state.windows.length) missing.times = true;
  } else {
    if (venueName(state) === null) missing.venue = true;
    if (state.day === null) missing.day = true;
    if (state.time === null) missing.start = true;
  }
  return missing;
}

/** What time it is in Bucharest. */
export type Now = { today: string; time: string };

/** Whether the form still has the hour the edited game starts at. */
export function keepsStart(state: Pick<OrganiseState, "day" | "time">, instant: string): boolean {
  return state.day === bucharestDate(instant) && state.time === bucharestTime(instant);
}

/** Whether a start is over: a game cannot be made for an hour of today that has passed (COURTAL-403). */
export function hasPassed(day: string | null, time: string | null, now: Now | null): boolean {
  return !!now && !!day && !!time && (day < now.today || (day === now.today && time <= now.time));
}

/** Whether Create game has everything it needs. */
export function canCreate(state: OrganiseState): boolean {
  return Object.keys(missingIn(state)).length === 0;
}

/** Each part's value as text, to tell when a part the API refused has been changed. */
export function partValues(state: OrganiseState): Record<OrganisePart, string> {
  return {
    venue: `${state.venueId ?? ""}:${state.venueText.trim()}`,
    day: state.day ?? "",
    start: state.time ?? "",
    length: `${state.lengthMinutes}:${state.lateCancelHours ?? ""}`,
    repeat: state.repeat,
    days: state.days.join(),
    times: state.windows.join(),
    join: JSON.stringify([state.openToEveryone, state.closedRows, state.linkJoin]),
    notes: state.notes,
  };
}

/** The part a field of `GameInput` belongs to, for a 400 from the API that names it. */
export function partOfField(field: string, state: Pick<OrganiseState, "court">): OrganisePart | null {
  const later = state.court === "find_later";
  switch (fieldRoot(field)) {
    case "venueId":
    case "customVenueName":
      return later ? null : "venue";
    case "day":
      return later ? null : "day";
    case "startTime":
    case "courtBooking":
      return later ? null : "start";
    case "lengthMinutes":
    case "lateCancelHours":
      return later ? null : "length";
    case "repeat":
      return later ? null : "repeat";
    case "candidateDays":
      return later ? "days" : null;
    case "timeWindowIds":
      return later ? "times" : null;
    case "openToEveryone":
    case "publicPositionIds":
    case "linkJoin":
      return "join";
    case "notes":
      return "notes";
    default:
      return null;
  }
}

export type Action =
  | { type: "sport"; sportId: string }
  | { type: "format"; formatId: string }
  | { type: "positions"; on: boolean }
  | { type: "level"; levelId: LevelId }
  | { type: "startAdding"; row: number }
  | { type: "draft"; value: string }
  | { type: "confirmAdding" }
  | { type: "remove"; row: number; index: number }
  | { type: "invite"; userId: string; firstName: string }
  | { type: "city"; cityId: string }
  /**
   * A venue chosen from the search, the map or the Courts tab. Its city becomes the game's: the search covers
   * the whole country (COURTAL-141). With the id alone, the rest is the reference data's.
   */
  | ({ type: "venue"; venueId: string } & Partial<VenueFacts>)
  /** Typing in the venue search: what was chosen before no longer holds. */
  | { type: "venueText"; value: string }
  | { type: "court"; court: CourtStatus }
  | { type: "day"; date: string }
  | { type: "hour"; hour: number }
  | { type: "minutes"; minutes: "00" | "30" }
  | { type: "length"; minutes: LengthMinutes }
  | { type: "repeat"; repeat: Repeat }
  | { type: "toggleDay"; date: string }
  | { type: "toggleWindow"; windowId: TimeWindowId }
  /** "Find one later" with these days and time windows, in place of the ones picked (see preset.ts). */
  | { type: "later"; days: string[]; windows: TimeWindowId[] }
  | { type: "openToEveryone"; on: boolean }
  | { type: "toggleOpenRow"; row: number }
  | { type: "linkJoin"; linkJoin: LinkJoin }
  /** "For a group", or `null` for none. */
  | { type: "group"; groupId: string | null }
  /** "Cancelling is late", or `null` for none. */
  | { type: "lateCancel"; hours: LateCancelHours | null }
  | { type: "notes"; value: string }
  | { type: "bookCourt"; on: boolean }
  /** A free time of the venue, or a court I already booked: the day, the start and the length at once. */
  | { type: "slot"; day: string; time: string; lengthMinutes: LengthMinutes; bookCourt: boolean }
  | { type: "reset"; state: OrganiseState };

const pad = (n: number) => String(n).padStart(2, "0");

function toggle<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

/** Puts a spot into the first row with room, or returns null when every spot is taken. */
function placeInFirstFree(reference: OrganiseReference, state: OrganiseState, spot: Spot): Spot[][] | null {
  const row = firstFreeRow(reference, state);
  if (row < 0) return null;
  return state.slots.map((r, i) => (i === row ? [...r, spot] : r));
}

/** The same person, also when added again in another format. */
function samePerson(a: Spot, b: Spot): boolean {
  if (a === b) return true;
  if (a.kind === "friend" && b.kind === "friend") return a.userId === b.userId;
  return a.kind === "name" && b.kind === "name" && a.name === b.name;
}

/** Changes the form, as the prototype's Organise sheet does. */
export function makeReducer(reference: OrganiseReference) {
  return function reduce(state: OrganiseState, action: Action): OrganiseState {
    switch (action.type) {
      case "sport": {
        const sport = sportOf(reference, action.sportId);
        const next = {
          ...state,
          sportId: sport.id,
          formatId: sport.defaultFormatId,
          ...venueAfter(reference, state, { sportId: sport.id, cityId: state.cityId }),
          adding: null,
          // A group is of one sport.
          groupId: sport.id === state.sportId ? state.groupId : null,
          closedRows: [],
          openedRows: [],
          kept: {},
        };
        return withPlayersOf(reference, state, next);
      }
      case "format": {
        if (action.formatId === state.formatId) return state;
        const { slots, closedRows, openedRows } = state;
        const kept = { ...state.kept, [state.formatId]: { slots, closedRows, openedRows } };
        const next = {
          ...state,
          formatId: action.formatId,
          adding: null,
          closedRows: [],
          openedRows: [],
          kept,
        };
        const before = state.kept[action.formatId];
        if (!before) return withPlayersOf(reference, state, next);
        // Back to a format from before: its players as they were, and those added meanwhile where there is room.
        const there = before.slots.flat();
        const people = [...slots.flat(), ...state.leftOut];
        return leavingOut(
          people,
          people
            .filter((spot) => spot.kind !== "you" && !there.some((one) => samePerson(one, spot)))
            .reduce<OrganiseState>(
              (now, spot) => ({ ...now, slots: placeInFirstFree(reference, now, spot) ?? now.slots }),
              { ...next, ...before },
            ),
        );
      }
      case "positions": {
        // Keep everyone: all in one row without positions, or back into positions in order with them.
        const next = {
          ...state,
          positionsOn: action.on,
          adding: null,
          closedRows: [],
          openedRows: [],
          kept: {},
        };
        return withPlayersOf(reference, state, next);
      }
      case "level":
        return { ...state, levelId: action.levelId };
      case "startAdding":
        return { ...state, adding: action.row, draft: "" };
      case "draft":
        return { ...state, draft: action.value };
      case "confirmAdding": {
        const name = state.draft.trim();
        const row = state.adding;
        if (!name || row === null) return state;
        const total = rowsOf(reference, state)[row]?.total ?? 0;
        if ((state.slots[row]?.length ?? 0) >= total) return { ...state, adding: null, draft: "" };
        const slots = state.slots.map((r, i) => (i === row ? [...r, { kind: "name" as const, name }] : r));
        return { ...state, slots, adding: null, draft: "" };
      }
      case "remove": {
        const spot = state.slots[action.row]?.[action.index];
        if (!spot || spot.kind === "you" || spot.kind === "joined") return state;
        const slots = state.slots.map((r, i) =>
          i === action.row ? r.filter((_, j) => j !== action.index) : r,
        );
        // Taken out, also of the formats they were kept in.
        const kept = Object.fromEntries(
          Object.entries(state.kept).map(([format, was]) => [
            format,
            { ...was, slots: was.slots.map((r) => r.filter((one) => one !== spot)) },
          ]),
        );
        return { ...state, slots, kept };
      }
      case "invite": {
        const already = state.slots.flat().some((s) => s.kind === "friend" && s.userId === action.userId);
        if (already) return state;
        const slots = placeInFirstFree(reference, state, {
          kind: "friend",
          userId: action.userId,
          firstName: action.firstName,
        });
        return slots ? { ...state, slots } : state;
      }
      case "city":
        return {
          ...state,
          cityId: action.cityId,
          ...venueAfter(reference, state, { sportId: state.sportId, cityId: action.cityId }),
        };
      case "venue": {
        const { name, cityId, sportIds } = action;
        const facts =
          name && cityId ? { name, cityId, sportIds: sportIds ?? [] } : factsOf(reference, action.venueId);
        if (!facts) return state;
        return {
          ...state,
          cityId: facts.cityId,
          venueId: action.venueId,
          venueFacts: facts,
          venueText: facts.name,
        };
      }
      case "venueText":
        return { ...state, venueId: null, venueFacts: null, venueText: action.value };
      case "court":
        // A group's game needs its court (GameInput.groupId).
        return { ...state, court: action.court, groupId: action.court === "have" ? state.groupId : null };
      case "group":
        return { ...state, groupId: action.groupId };
      case "lateCancel":
        return { ...state, lateCancelHours: action.hours };
      case "notes":
        return { ...state, notes: action.value };
      case "bookCourt":
        return { ...state, bookCourt: action.on };
      case "slot": {
        const { day, time, lengthMinutes, bookCourt } = action;
        return { ...state, day, time, lengthMinutes, bookCourt };
      }
      case "day":
        return { ...state, day: action.date };
      case "hour": {
        const minutes = state.time?.split(":")[1] ?? "00";
        return { ...state, time: `${pad(action.hour)}:${minutes}` };
      }
      case "minutes": {
        // As in the prototype, picking the minutes first starts from 19.
        const hour = state.time?.split(":")[0] ?? "19";
        return { ...state, time: `${hour}:${action.minutes}` };
      }
      case "length":
        return { ...state, lengthMinutes: action.minutes };
      case "repeat":
        return { ...state, repeat: action.repeat };
      case "toggleDay":
        return { ...state, days: toggle(state.days, action.date).sort() };
      case "toggleWindow": {
        // Anytime stands alone: picking it clears the others, and picking another clears Anytime.
        if (action.windowId === "anytime") {
          return { ...state, windows: state.windows.includes("anytime") ? [] : ["anytime"] };
        }
        return {
          ...state,
          windows: toggle(
            state.windows.filter((w) => w !== "anytime"),
            action.windowId,
          ),
        };
      }
      case "later":
        return {
          ...state,
          days: [...new Set(action.days)].sort(),
          // Anytime stands alone, as when it is picked by hand.
          windows: action.windows.includes("anytime") ? ["anytime"] : [...new Set(action.windows)],
        };
      case "openToEveryone":
        return { ...state, openToEveryone: action.on };
      case "toggleOpenRow":
        return { ...state, closedRows: toggle(state.closedRows, action.row) };
      case "linkJoin":
        return { ...state, linkJoin: action.linkJoin };
      case "reset":
        return action.state;
    }
  };
}

/** The form as the API's `GameInput`. Call only when `canCreate()` is true. */
export function toGameInput(reference: OrganiseReference, state: OrganiseState): GameInput {
  const withPositions = positionsEnabled(reference, state);
  const rows = rowsOf(reference, state);
  const free = freeSpots(reference, state);
  const positionOf = (row: number) => (withPositions ? rows[row].positionId : null);
  const later = state.court === "find_later";

  let organiserPositionId: string | null = null;
  const namedPlayers: GameInput["namedPlayers"] = [];
  state.slots.forEach((row, i) => {
    for (const spot of row) {
      if (spot.kind === "you") organiserPositionId = positionOf(i);
      else if (spot.kind === "name") namedPlayers.push({ positionId: positionOf(i), name: spot.name });
      else if (spot.kind === "friend") namedPlayers.push({ positionId: positionOf(i), userId: spot.userId });
      // Those who joined keep their spots without being sent.
    }
  });

  // Rows strangers may ask for: those with free spots the organiser left ticked, and those open before an edit.
  const openRows = rows
    .map((_, i) => i)
    .filter((i) => (free[i] > 0 || state.openedRows.includes(i)) && !state.closedRows.includes(i));
  const openToEveryone = state.openToEveryone && openRows.length > 0;

  return {
    sportId: state.sportId,
    formatId: formatOf(reference, state).id,
    positionsEnabled: withPositions,
    levelId: state.levelId,
    cityId: state.cityId,
    venueId: later ? null : state.venueId,
    customVenueName: later || state.venueId ? null : venueName(state),
    court: state.court,
    day: later ? null : state.day,
    startTime: later ? null : state.time,
    candidateDays: later ? state.days : [],
    timeWindowIds: later ? state.windows : [],
    lengthMinutes: state.lengthMinutes,
    repeat: state.repeat,
    openToEveryone,
    // Without positions, an empty list opens every spot (GameInput.publicPositionIds).
    publicPositionIds: openToEveryone && withPositions ? openRows.map((i) => rows[i].positionId!) : [],
    linkJoin: state.linkJoin,
    // Always sent, so that an edit keeps the game's group, or none.
    groupId: later ? null : state.groupId,
    // A group's game uses the group's late time, and a game without a time has none (GameInput).
    lateCancelHours: later || state.groupId ? null : state.lateCancelHours,
    // Always sent: an edit replaces the notes like every other field, so leaving them out would clear them.
    notes: state.notes.trim() || null,
    organiserPositionId,
    namedPlayers,
  };
}
