import type { components } from "@/lib/api/schema";
import type { LevelId, OrganiseReference, TimeWindowId } from "@/lib/reference";
import { bucharestDate, bucharestTime } from "@/lib/dates";

import {
  DEFAULTS,
  formatOf,
  hasPositionChoice,
  initialState,
  LENGTHS,
  rowsOf,
  sportOf,
  type LengthMinutes,
  type OrganiseState,
  type Spot,
} from "./form";

export type Game = components["schemas"]["Game"];
type GameInput = components["schemas"]["GameInput"];

/**
 * What an edit to a game of a series changes (COURTAL-92): only this game, or this game and the ones the
 * series adds after it.
 */
export type EditScope = "this" | "following";

/** Whether Edit game asks what the edit changes: for a game of a series that still goes on. */
export function asksScope(game: Game | null | undefined): boolean {
  return !!game?.series && game.series.status !== "ended";
}

/**
 * Whether the form leaves Repeat out. How a series repeats changes with "This and the next ones"; an edit
 * to one game of it cannot change that.
 */
export function hidesRepeat(game: Game | null | undefined, scope: EditScope): boolean {
  return !!game?.series && !(asksScope(game) && scope === "following");
}

/** What Save changes sends: an edit that cannot change how the game repeats sends that as the game has it. */
export function editInput(input: GameInput, game: Game, scope: EditScope): GameInput {
  return hidesRepeat(game, scope) ? { ...input, repeat: game.repeat } : input;
}

/** The Edit game sheet's name in the URL: `?sheet=edit:{gameId}`. */
export const EDIT_SHEET = "edit";

/**
 * Whether the website can edit this game yet. An edit sends the players the organiser added, and the API
 * does not say which players with an account those are: the others joined by themselves and keep their
 * spots without being sent. Until it does, only a game whose other players were all added by name can be
 * edited without losing or doubling someone.
 */
export function editable(game: Game): boolean {
  return game.roster.every((row) => row.players.every((player) => player.organiser || player.guest));
}

/**
 * The Organise form filled in from a game, for Edit game. `today` is the day in Cluj, "YYYY-MM-DD": the
 * days of a "Find one later" game that have passed are left out, as the API takes none of them.
 */
export function stateFromGame(reference: OrganiseReference, game: Game, today: string): OrganiseState {
  const sport = sportOf(reference, game.sportId);
  const format = formatOf(reference, { sportId: sport.id, formatId: game.formatId });
  // "Play with positions" is on unless the game turned it off; a format with one position ignores it.
  const base = {
    sportId: sport.id,
    formatId: format.id,
    positionsOn: hasPositionChoice(format) ? game.positionsEnabled : true,
  };
  const rows = rowsOf(reference, base);

  const slots: Spot[][] = rows.map((row) => {
    const players = game.roster.find((r) => (r.positionId ?? null) === row.positionId)?.players ?? [];
    return players.map((player): Spot => {
      if (player.organiser) return { kind: "you" };
      if (player.userId) return { kind: "friend", userId: player.userId, firstName: player.firstName };
      return { kind: "name", name: player.firstName };
    });
  });
  // The organiser is always in the game: in the first row if the roster did not say where.
  if (!slots.some((row) => row.some((spot) => spot.kind === "you"))) slots[0]?.unshift({ kind: "you" });

  const later = game.court === "find_later";
  const length = LENGTHS.includes(game.lengthMinutes as LengthMinutes)
    ? (game.lengthMinutes as LengthMinutes)
    : DEFAULTS.lengthMinutes;

  // Rows strangers cannot ask for: with positions, those that are not public. Without, every spot is open.
  const closedRows =
    game.openToEveryone && base.positionsOn && hasPositionChoice(format)
      ? rows.flatMap((row, i) =>
          row.positionId && game.publicPositionIds.includes(row.positionId) ? [] : [i],
        )
      : [];

  return {
    ...initialState(reference, sport.id, game.cityId),
    ...base,
    levelId: game.levelId as LevelId,
    slots,
    // A venue from the search, or with no id a place the organiser typed.
    venueId: later ? null : (game.venue.id ?? null),
    venueText: later ? "" : game.venue.name,
    court: game.court,
    day: !later && game.startsAt ? bucharestDate(game.startsAt) : null,
    time: !later && game.startsAt ? bucharestTime(game.startsAt) : null,
    lengthMinutes: length,
    repeat: game.repeat,
    days: later ? game.candidateDays.filter((day) => day >= today).sort() : [],
    windows: later ? (game.timeWindowIds as TimeWindowId[]) : [],
    openToEveryone: game.openToEveryone,
    closedRows,
    linkJoin: game.linkJoin,
    groupId: game.groupId ?? null,
    lateCancelHours: game.lateCancelHours ?? null,
    notes: game.notes ?? "",
    // A court booked for the game moves with it; a game without one is not given one unasked.
    bookCourt: !!game.courtBooking,
  };
}
