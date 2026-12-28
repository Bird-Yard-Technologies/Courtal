import { format, type Messages } from "@/i18n/messages";
import { bucharestDate, fullDate, nextDay, shortDate } from "@/lib/dates";
import type { Language } from "@/lib/language";

import { plural, type MyGame, type OpenGame } from "./card";

type Texts = Messages["games"];

/** A game you organise that has a time, as the calendar can place it. */
export type TimedGame = MyGame & { startsAt: string };

/** The chosen day: the one in the URL if it is in this week, otherwise today. */
export function chosenDay(fromUrl: string | null, week: readonly string[]): string {
  return fromUrl && week.includes(fromUrl) ? fromUrl : week[0];
}

/** Whether a game is for the sport chosen in the filter ("all" or a sport id). */
export function forSport(game: { sportId: string }, sport: string): boolean {
  return sport === "all" || game.sportId === sport;
}

/** The games that start on a day in Cluj, in time order. */
export function onDay<T extends { startsAt: string }>(games: readonly T[], day: string): T[] {
  return games.filter((game) => bucharestDate(game.startsAt) === day).sort(byStart);
}

export function byStart(a: { startsAt: string }, b: { startsAt: string }): number {
  return a.startsAt.localeCompare(b.startsAt);
}

const IN_THE_GAME: ReadonlyArray<MyGame["myStatus"]> = [
  "accepted",
  "requested",
  "to_confirm",
  "signed_up",
  "reserve",
];

/** The coming games you are in or asked to join, soonest first and those without a time last (COURTAL-316). */
export function joinedGames(games: readonly MyGame[]): MyGame[] {
  return games
    .filter((game) => game.status === "scheduled" && IN_THE_GAME.includes(game.myStatus))
    .sort((a, b) => (a.startsAt ?? "9").localeCompare(b.startsAt ?? "9"));
}

/**
 * The game you play next: the first with a time among those you organise and those you are in. One you only
 * asked to join, or are a reserve for, is not yours to play yet.
 */
export function nextGame(
  organised: readonly MyGame[],
  joined: readonly MyGame[],
  now: Date,
): TimedGame | null {
  const playing: ReadonlyArray<MyGame["myStatus"]> = ["accepted", "to_confirm", "signed_up"];
  return (
    [...organised, ...joined.filter((game) => playing.includes(game.myStatus))]
      .filter((game): game is TimedGame => game.status === "scheduled" && game.startsAt !== null)
      .filter((game) => Date.parse(game.startsAt) > now.getTime())
      .sort(byStart)[0] ?? null
  );
}

/** The games you organise this week that have a time: scheduled, and starting on one of the week's days. */
export function organisedThisWeek(games: readonly MyGame[], week: readonly string[]): TimedGame[] {
  return games
    .filter((game): game is TimedGame => game.status === "scheduled" && game.startsAt !== null)
    .filter((game) => week.includes(bucharestDate(game.startsAt)))
    .sort(byStart);
}

/**
 * The games you organise with "Find one later", which have no time yet: scheduled, and with at least one day
 * they could be on from today. While their days are not known, they show.
 */
export function organisedLater(
  games: readonly MyGame[],
  candidateDays: Readonly<Record<string, readonly string[]>>,
  today: string,
): MyGame[] {
  return games.filter((game) => {
    if (game.status !== "scheduled" || game.startsAt !== null) return false;
    const days = candidateDays[game.id];
    return !days?.length || days.some((day) => day >= today);
  });
}

/** Your cancelled games with money still to give back to somebody (COURTAL-416). */
export function toGiveBack(games: readonly MyGame[]): MyGame[] {
  return games.filter((game) => game.status === "cancelled");
}

/**
 * The dots under a day in the week strip, as in the prototype: a green dot for each open game, up to three,
 * and a dark one when you organise a game that day (then up to two green ones).
 */
export function dotsFor(openCount: number, mine: boolean): Array<"open" | "mine"> {
  const open = Array.from({ length: Math.min(openCount, mine ? 2 : 3) }, () => "open" as const);
  return mine ? [...open, "mine"] : open;
}

/** "1 game", "3 games", "20 de meciuri". */
export function gamesCount(n: number, t: Texts, language: Language): string {
  return plural(n, { one: t.gamesOne, other: t.gamesOther, many: t.gamesMany }, language);
}

/** The title over the day's games: "Today", "Tomorrow, Wed 2 Dec", "Friday 4 December". */
export function dayTitle(day: string, today: string, t: Texts, language: Language): string {
  if (day === today) return t.today;
  if (day === nextDay(today)) return format(t.tomorrow, { date: shortDate(day, language) });
  return fullDate(day, language);
}

/** The open games for the sport, in time order. */
export function openForSport(games: readonly OpenGame[], sport: string): OpenGame[] {
  return games.filter((game) => forSport(game, sport)).sort(byStart);
}
