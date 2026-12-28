import { format, type Messages } from "@/i18n/messages";
import type { components } from "@/lib/api/schema";
import { addDays, bucharestDate, bucharestTime, dateInText, weekdayIndex, weekdayOf } from "@/lib/dates";
import type { Language } from "@/lib/language";

export type Series = components["schemas"]["Series"];
export type SeriesStatus = Series["status"];
/** A game as its organiser gets it: the only answer of the API that says how a game repeats. */
export type Game = components["schemas"]["Game"];

type Texts = Messages["gameSheet"];

/** The weekday ids of the seed, Monday first. */
const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
/** A Monday, to turn a weekday into a date that falls on it. */
const A_MONDAY = "2024-01-01";

/** The series of a game, while it can still be paused, resumed or ended. */
export function liveSeries(game: Pick<Game, "series"> | undefined): Series | undefined {
  return game?.series && game.series.status !== "ended" ? game.series : undefined;
}

/**
 * How this game repeats, for its labels: "weekly" or "biweekly" while its series goes on (also when paused)
 * and the game is on the series' own weekday and time. `null` otherwise: a game moved to another day with
 * "Only this game" is not "every Wednesday".
 */
export function repeatOf(game: Pick<Game, "series" | "startsAt"> | undefined): Series["repeat"] | null {
  const series = liveSeries(game);
  if (!series || !game?.startsAt) return null;
  const sameDay = WEEKDAYS[weekdayIndex(bucharestDate(game.startsAt))] === series.weekday;
  const sameTime = bucharestTime(game.startsAt) === series.startTime.slice(0, 5);
  return sameDay && sameTime ? series.repeat : null;
}

/** "Every Wednesday, 19:00-20:30" or "Every other Wednesday, ...": "When" of a repeating game. */
export function whenRepeating(
  game: { startsAt: string; endsAt: string | null },
  repeat: Series["repeat"],
  t: Texts,
  language: Language,
): string {
  const weekday = weekdayOf(bucharestDate(game.startsAt), language);
  const day = format(repeat === "weekly" ? t.whenEvery : t.whenEveryOther, { day: weekday });
  const end = game.endsAt ? `-${bucharestTime(game.endsAt)}` : "";
  return `${day}, ${bucharestTime(game.startsAt)}${end}`;
}

/** The series in words: "Every Wednesday at 19:00", "Every other Wednesday at 19:00". */
export function seriesLine(series: Series, t: Texts, language: Language): string {
  const index = Math.max(0, WEEKDAYS.indexOf(series.weekday));
  return format(series.repeat === "weekly" ? t.seriesWeekly : t.seriesBiweekly, {
    weekday: weekdayOf(addDays(A_MONDAY, index), language),
    time: series.startTime.slice(0, 5),
  });
}

/**
 * What comes next in the series: paused, or the day of the game that is added next. `null` for a series
 * with nothing more to add.
 */
export function seriesNote(series: Series, t: Texts, language: Language): string | null {
  if (series.status === "paused") return t.seriesPaused;
  if (series.status !== "active" || !series.nextDay) return null;
  return format(t.seriesNext, { date: dateInText(series.nextDay, language) });
}

/** What the organiser can do to the series now. An ended series takes no more changes. */
export function seriesActions(series: Series): ("pause" | "resume" | "end")[] {
  if (series.status === "active") return ["pause", "end"];
  if (series.status === "paused") return ["resume", "end"];
  return [];
}

/** The status each action asks for. */
export const SERIES_STATUS: Record<"pause" | "resume" | "end", SeriesStatus> = {
  pause: "paused",
  resume: "active",
  end: "ended",
};

/** What to say after pausing, resuming or ending the series. */
export function seriesDone(action: "pause" | "resume" | "end", t: Texts): string {
  return { pause: t.seriesPausedDone, resume: t.seriesResumed, end: t.seriesEnded }[action];
}

/**
 * The players carried over from last time who have not confirmed this game yet (decision D8), by user id.
 * Only the organiser's game says so.
 */
export function unconfirmed(game: Pick<Game, "roster"> | undefined): Set<string> {
  const ids = new Set<string>();
  for (const row of game?.roster ?? []) {
    for (const player of row.players) {
      if (player.confirmed === false && player.userId) ids.add(player.userId);
    }
  }
  return ids;
}
