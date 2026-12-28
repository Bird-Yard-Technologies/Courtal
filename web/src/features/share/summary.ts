import { format, type Messages } from "@/i18n/messages";
import type { ShareReference } from "@/lib/reference";
import {
  bucharestDate,
  bucharestTime,
  dayInText,
  longDate,
  nextDay,
  weekdayIndex,
  weekdayOf,
} from "@/lib/dates";
import type { Language } from "@/lib/language";

import type { Game } from "./game-cache";

type Texts = Messages["share"];

/** "a, b and c", as the prototype's listJoin. */
export function listJoin(items: string[], and: string): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}`;
}

/** "Thu and Sat", "Joi și sâm": days in a list, which starts the line. */
export function daysJoin(days: string[], and: string, language: Language): string {
  return listJoin(
    days.map((day, i) => (i === 0 ? day : dayInText(day, language))),
    and,
  );
}

/**
 * The card's date line, as in the prototype:
 * - "Saturday 5 Dec, 19:00-20:30", or "Today, ..." and "Tomorrow, ...";
 * - "Every Saturday, 19:00-20:30" and "Every other Saturday, ..." for repeating games;
 * - "Sat and Sun, evening or morning" for "Find one later" games.
 */
export function whenLine(
  game: Game,
  ref: ShareReference,
  t: Texts,
  language: Language,
  today: string,
): string {
  if (game.court === "find_later" || !game.startsAt) {
    const days = [...game.candidateDays].sort().map((date) => ref.weekdays[weekdayIndex(date)]);
    const windows = game.timeWindowIds.map((id) => ref.timeWindows[id]);
    return [daysJoin(days, t.and, language), listJoin(windows, t.or)].filter(Boolean).join(", ");
  }
  const date = bucharestDate(game.startsAt);
  const weekday = weekdayOf(date, language);
  let day: string;
  if (game.repeat === "weekly") day = format(t.every, { day: weekday });
  else if (game.repeat === "biweekly") day = format(t.everyOther, { day: weekday });
  else if (date === today) day = t.today;
  else if (date === nextDay(today)) day = t.tomorrow;
  else day = longDate(date, language);
  const end = game.endsAt ? `-${bucharestTime(game.endsAt)}` : "";
  return `${day}, ${bucharestTime(game.startsAt)}${end}`;
}

/** "Făget Sport Arena, Intermediate", or "No court yet, Intermediate". */
export function venueLine(game: Game, ref: ShareReference, t: Texts): string {
  const place = game.court === "find_later" ? t.noCourt : game.venue.name;
  return `${place}, ${ref.levels[game.levelId]}`;
}

/**
 * Who is still needed: "Need 1 goalkeeper, 3 defenders, 2 midfielders and 3 forwards", "3 spots left" when
 * the spots have no named positions, or "Full".
 */
export function needLine(game: Game, ref: ShareReference, t: Texts): string {
  const open = game.roster
    .map((row) => ({ positionId: row.positionId, left: row.total - row.filled }))
    .filter((row) => row.left > 0);
  const total = open.reduce((sum, row) => sum + row.left, 0);
  if (total === 0) return t.full;
  const named =
    game.positionsEnabled &&
    open.every(
      (row) =>
        row.positionId !== null && ref.positions[row.positionId] && !ref.positions[row.positionId].generic,
    );
  if (!named) return total === 1 ? t.spotsOne : format(t.spotsOther, { n: total });
  const parts = open.map(({ positionId, left }) => {
    const position = ref.positions[positionId as string];
    return `${left} ${left === 1 ? position.one : position.other}`;
  });
  return format(t.need, { list: listJoin(parts, t.and) });
}

/** The share menu's title: "Football 6v6, Sat 19:00", or "Football 6v6, this week". */
export function shareTitle(game: Game, ref: ShareReference, t: Texts): string {
  if (game.court === "find_later" || !game.startsAt) return `${game.title}, ${t.thisWeek}`;
  const date = bucharestDate(game.startsAt);
  return `${game.title}, ${ref.weekdays[weekdayIndex(date)]} ${bucharestTime(game.startsAt)}`;
}

/** The invite link as the screenshot shows it: "courtal.app/g/7KQ2". */
export function shortLink(link: string): string {
  return link.replace(/^https?:\/\//, "");
}
