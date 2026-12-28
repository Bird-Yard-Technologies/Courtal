import { plural } from "@/features/games/card";
import { levelText } from "@/features/level/level";
import { organiseEntry } from "@/features/organise/preset";
import { knownCityName } from "@/features/place/place-api";
import { daysJoin, listJoin } from "@/features/share/summary";
import { format, type Messages } from "@/i18n/messages";
import type { components } from "@/lib/api/schema";
import { addDays, dayInText, weekdayIndex } from "@/lib/dates";
import type { Language } from "@/lib/language";
import type { TimeWindowId } from "@/lib/reference";

export type MatchRequest = components["schemas"]["MatchRequest"];
export type MatchRequestInput = components["schemas"]["MatchRequestInput"];
export type Match = components["schemas"]["Match"];

type Texts = Messages["requests"];

/** What the results screen and Your requests show, in the page's language. Built by `requestsReference()`. */
export type RequestsReference = {
  sports: Array<{ id: string; label: string }>;
  cities: Array<{ id: string; label: string }>;
  /** `phrase` is the window inside a sentence: "in the evening", "seara". */
  timeWindows: Array<{ id: TimeWindowId; label: string; hours: string; phrase: string }>;
  /** Short weekday names, Monday first: "Thu", "Joi". */
  weekdays: string[];
  /** How many hours the hour grid has: a day with all of them picked is "any time". */
  hourCount: number;
  /** The Beginner level's name inside a sentence, for an unleveled player (decision D7). */
  beginner: string;
};

const pad = (n: number) => String(n).padStart(2, "0");
const sorted = <T>(list: readonly T[]) => [...list].sort();

/** Start hours as the prototype writes them: [18, 19, 21] is "18-20" and "21-22". */
export function hourRanges(hours: readonly number[]): string[] {
  const ranges: Array<[number, number]> = [];
  for (const hour of [...hours].sort((a, b) => a - b)) {
    const last = ranges.at(-1);
    if (last && last[1] === hour) last[1] = hour + 1;
    else ranges.push([hour, hour + 1]);
  }
  return ranges.map(([from, to]) => `${pad(from)}-${pad(to)}`);
}

const shortDay = (date: string, ref: RequestsReference) => ref.weekdays[weekdayIndex(date)] ?? date;

/**
 * My level for the request's sport, inside a sentence: "level 3.4", or "unleveled" without one. A request
 * has no level of its own; matching uses mine (decisions D7 and D24).
 */
export function levelPart(level: number | null, t: Texts, language: Language): string {
  return level === null ? t.unleveled : format(t.level, { level: levelText(level, language) });
}

/** "Tennis, level 3.4": the title of a request on Home, and the start of its summary. */
export function requestTitle(
  request: MatchRequest,
  ref: RequestsReference,
  t: Texts,
  language: Language,
): string {
  const sport = ref.sports.find((s) => s.id === request.sportId)?.label ?? request.sportId;
  return format(t.title, { sport, level: levelPart(request.level, t, language) });
}

/**
 * When the request is for, as the prototype writes it: "Thu and Sat in the evening", "Any day at any
 * time", or with "Per day" on, each day with its hours: "Thu 18-20, Sat any time".
 */
export function whenText(
  request: MatchRequest,
  ref: RequestsReference,
  t: Texts,
  language: Language,
): string {
  const days = sorted(request.days);
  if (request.perDay) {
    const hours = new Map(request.hoursByDay.map((entry) => [entry.day, entry.hours]));
    return days
      .map((day, i) => {
        const picked = hours.get(day) ?? [];
        const when = picked.length >= ref.hourCount ? t.anyTime : listJoin(hourRanges(picked), t.and);
        const name = shortDay(day, ref);
        return `${i === 0 ? name : dayInText(name, language)} ${when}`;
      })
      .join(", ");
  }
  const phrase = (id: TimeWindowId) => ref.timeWindows.find((w) => w.id === id)?.phrase ?? "";
  const windows =
    request.timeWindowIds.includes("anytime") || request.timeWindowIds.length === 0
      ? phrase("anytime")
      : listJoin(
          ref.timeWindows.filter((w) => request.timeWindowIds.includes(w.id)).map((w) => w.phrase),
          t.or,
        );
  const which =
    days.length === 7
      ? t.anyDay
      : daysJoin(
          days.map((day) => shortDay(day, ref)),
          t.and,
          language,
        );
  return `${which} ${windows}`;
}

/**
 * Where the matches come from: "within 5 km" when the request has the device's location, otherwise the
 * whole city, "in Cluj-Napoca" (decision D7: without a location the distance is not used).
 */
export function whereText(request: MatchRequest, ref: RequestsReference, t: Texts): string {
  if (request.near) return format(t.within, { km: request.distanceKm });
  return cityText(request, ref, t);
}

/** "in Cluj-Napoca": the request's city, on its card, so two searches in two cities do not look the same. */
export function cityText(request: MatchRequest, ref: RequestsReference, t: Texts): string {
  const city = ref.cities.find((c) => c.id === request.cityId)?.label ?? knownCityName(request.cityId);
  return format(t.inCity, { city });
}

/** The one line under "Finding your match": "Tennis, level 3.4. Thu and Sat in the evening, within 5 km". */
export function summary(request: MatchRequest, ref: RequestsReference, t: Texts, language: Language): string {
  return format(t.summary, {
    title: requestTitle(request, ref, t, language),
    when: whenText(request, ref, t, language),
    where: whereText(request, ref, t),
  });
}

/** The results screen's title: "3 matches", "1 match", or "Still looking" with none. */
export function resultsTitle(count: number, t: Texts, language: Language): string {
  if (count === 0) return t.stillLooking;
  return plural(count, { one: t.matchesOne, other: t.matchesOther, many: t.matchesMany }, language);
}

/** The green line of a request on Home: "3 matches, request open", or "Request open, no match yet". */
export function cardStatus(count: number, t: Texts, language: Language): string {
  if (count === 0) return t.openNoMatch;
  return format(t.openWithMatches, { matches: resultsTitle(count, t, language) });
}

/* ---------- The filter bar ---------- */

/** Today and the six days after it: the days a request can be for. */
export function weekFrom(today: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(today, i));
}

export type DayChoiceId = "today" | "tomorrow" | "weekend" | "week";

/**
 * The Days menu's quick choices, as in the prototype. "This weekend" is the Saturday and Sunday of the
 * coming seven days; on a Sunday it is today alone, because the next Saturday is another weekend.
 */
export function dayChoices(today: string): Array<{ id: DayChoiceId; days: string[] }> {
  const week = weekFrom(today);
  // Monday is 0, so Saturday is 5 and Sunday 6.
  const weekend =
    weekdayIndex(today) === 6 ? [today] : week.filter((day) => weekdayIndex(day) >= 5).slice(0, 2);
  return [
    { id: "today", days: [today] },
    { id: "tomorrow", days: [week[1]] },
    { id: "weekend", days: weekend },
    { id: "week", days: week },
  ];
}

/** Which quick choice the request's days are, if any. */
export function dayChoiceOf(request: MatchRequest, today: string): DayChoiceId | null {
  const key = sorted(request.days).join(",");
  return dayChoices(today).find((choice) => choice.days.join(",") === key)?.id ?? null;
}

/** The Days button: "Today", "This weekend", or the days themselves, "Thu and Sat". */
export function daysLabel(
  request: MatchRequest,
  today: string,
  ref: RequestsReference,
  t: Texts,
  language: Language,
): string {
  const choice = dayChoiceOf(request, today);
  if (choice) return t.days[choice];
  return daysJoin(
    sorted(request.days).map((day) => shortDay(day, ref)),
    t.and,
    language,
  );
}

/** The Time button: "Evening", "Morning or evening", "Any time", or "Custom hours" with "Per day" on. */
export function timeLabel(request: MatchRequest, ref: RequestsReference, t: Texts): string {
  if (request.perDay) return t.customHours;
  if (request.timeWindowIds.includes("anytime") || request.timeWindowIds.length === 0) return t.anyTimeLabel;
  return listJoin(
    ref.timeWindows.filter((w) => request.timeWindowIds.includes(w.id)).map((w) => w.label),
    t.or,
  );
}

/** A change made from the filter bar. */
export type FilterChange =
  | { type: "sport"; sportId: string }
  | { type: "city"; cityId: string }
  | { type: "time"; windowId: TimeWindowId }
  | { type: "days"; days: string[] };

/**
 * The request with one filter changed, as the body that saves it: saving replaces the whole request.
 * - Days that have passed are left out, since the API takes today and the six days after it.
 * - A new time or new days turn "Per day" off, as in the prototype; new days keep the time windows, or
 *   "Anytime" when there were none.
 * - The place the distance is measured from stays as it was sent, except in another city, where it means
 *   nothing: the filter bar does not ask for the device's location again.
 */
export function withFilter(request: MatchRequest, change: FilterChange, today: string): MatchRequestInput {
  const week = weekFrom(today);
  const stillAhead = sorted(request.days).filter((day) => week.includes(day));
  const days = stillAhead.length ? stillAhead : sorted(request.days);
  const input: MatchRequestInput = {
    sportId: request.sportId,
    cityId: request.cityId,
    distanceKm: request.distanceKm,
    near: request.near,
    days,
    perDay: request.perDay,
    timeWindowIds: request.perDay ? [] : [...request.timeWindowIds],
    hoursByDay: request.perDay
      ? request.hoursByDay.filter((entry) => days.includes(entry.day)).map((entry) => ({ ...entry }))
      : [],
  };
  const windows: TimeWindowId[] = input.timeWindowIds.length ? input.timeWindowIds : ["anytime"];
  switch (change.type) {
    case "sport":
      return { ...input, sportId: change.sportId };
    case "city":
      return change.cityId === request.cityId ? input : { ...input, cityId: change.cityId, near: null };
    case "time":
      return { ...input, perDay: false, timeWindowIds: [change.windowId], hoursByDay: [] };
    case "days":
      return { ...input, days: sorted(change.days), perDay: false, timeWindowIds: windows, hoursByDay: [] };
  }
}

/**
 * "Organise it yourself": the Organise sheet on "Find one later" with the request's sport, the days still
 * ahead and its time windows. A request with hours per day brings its days only.
 */
export function organiseFromRequest(request: MatchRequest, today: string): string {
  const week = weekFrom(today);
  return organiseEntry({
    court: "find_later",
    sportId: request.sportId,
    days: sorted(request.days).filter((day) => week.includes(day)),
    windows: request.perDay ? [] : [...request.timeWindowIds],
  });
}
