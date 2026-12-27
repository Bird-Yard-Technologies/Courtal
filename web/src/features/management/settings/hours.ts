import type { components } from "@/lib/api/schema";
import { addDays, weekdayOf } from "@/lib/dates";
import type { Language } from "@/lib/language";

import type { ClosedDay } from "./save";

/*
 * Opening hours, for a venue or for a court with its own. Every change here keeps them right: a day's hours never
 * overlap, each ends after it starts, and all are on the hour or the half hour.
 */

export type Day = components["schemas"]["OpeningDay"];
export type Interval = components["schemas"]["OpeningInterval"];

const STEP = 30;
const DAY_END = 24 * 60;
/** What a day that was closed gets when it is opened, if no other day says more. */
const USUAL: Interval[] = [{ opensAt: "08:00", closesAt: "22:00" }];

export const minutesOf = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

export const timeOf = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

const text = (hours: readonly Interval[]) =>
  hours.map(({ opensAt, closesAt }) => `${opensAt}-${closesAt}`).join(", ");

export const sameEveryDay = (days: readonly Day[]) =>
  days.every(({ hours }) => text(hours) === text(days[0].hours));

/** The hours in a few words: "07:00-23:00", or what to say when the days differ or all are closed. */
export function hoursText(days: readonly Day[], words: { closed: string; differs: string }): string {
  if (!sameEveryDay(days)) return words.differs;
  return text(days[0].hours) || words.closed;
}

/** "Luni", from "mon". */
export function weekdayName(weekday: Day["weekday"], language: Language): string {
  // Any Monday and the days after it.
  const index = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].indexOf(weekday);
  const name = weekdayOf(addDays("2026-01-05", index), language);
  return name.charAt(0).toLocaleUpperCase(language) + name.slice(1);
}

/** One day's hours for all of them. */
export const everyDay = (days: readonly Day[], hours: Interval[]): Day[] =>
  days.map((day) => ({ ...day, hours }));

export const setDay = (days: readonly Day[], weekday: Day["weekday"], hours: Interval[]): Day[] =>
  days.map((day) => (day.weekday === weekday ? { ...day, hours } : day));

/** The hours for a day that opens again: those of the first open day. */
export const openHours = (days: readonly Day[]): Interval[] =>
  days.find(({ hours }) => hours.length > 0)?.hours ?? USUAL;

/** Days in a row on which the same is closed, for the same reason. */
export type Closure = { from: string; to: string; courtIds: (string | null)[]; days: ClosedDay[] };

/** The closed days as closures, soonest first: a court closed all winter is one, not one for each day (COURTAL-351). */
export function closuresOf(closedDays: readonly ClosedDay[]): Closure[] {
  // What closes on one day for one reason.
  const byDay = new Map<string, ClosedDay[]>();
  for (const day of [...closedDays].sort((a, b) => a.date.localeCompare(b.date))) {
    const key = `${day.date} ${day.reason ?? ""}`;
    byDay.set(key, [...(byDay.get(key) ?? []), day]);
  }
  const closures: Closure[] = [];
  const last = new Map<string, Closure>();
  for (const days of byDay.values()) {
    const { date, reason } = days[0];
    const courtIds = days.map(({ courtId }) => courtId).sort();
    const same = `${courtIds.join()} ${reason ?? ""}`;
    const before = last.get(same);
    if (before && addDays(before.to, 1) === date) {
      before.to = date;
      before.days.push(...days);
    } else {
      const closure = { from: date, to: date, courtIds, days: [...days] };
      last.set(same, closure);
      closures.push(closure);
    }
  }
  return closures;
}

const range = (from: number, to: number) => {
  const times: string[] = [];
  for (let at = from; at <= to; at += STEP) times.push(timeOf(at));
  return times;
};

/** The times one part of the day can open at and close at, between the parts before and after it. */
export function choicesFor(hours: readonly Interval[], index: number) {
  const first = index === 0 ? 0 : minutesOf(hours[index - 1].closesAt) + STEP;
  const last = index === hours.length - 1 ? DAY_END : minutesOf(hours[index + 1].opensAt) - STEP;
  return { opens: range(first, last - STEP), closes: range(first + STEP, last) };
}

/** Changes when a part opens or closes. The other end moves along when it would come first. */
export function setTime(
  hours: readonly Interval[],
  index: number,
  edge: keyof Interval,
  time: string,
): Interval[] {
  const { opens, closes } = choicesFor(hours, index);
  const next = { ...hours[index], [edge]: time };
  if (minutesOf(next.closesAt) <= minutesOf(next.opensAt)) {
    if (edge === "opensAt") next.closesAt = closes[closes.length - 1];
    else next.opensAt = opens[0];
  }
  return hours.map((one, i) => (i === index ? next : one));
}

/** A break in the last part of the day: 13:00 to 15:00, or half an hour in the middle. Null when there is no room. */
export function addBreak(hours: readonly Interval[]): Interval[] | null {
  const last = hours[hours.length - 1];
  if (!last || hours.length > 1) return null;
  const [from, to] = [minutesOf(last.opensAt), minutesOf(last.closesAt)];
  let [start, end] = [13 * 60, 15 * 60];
  if (from >= start || to <= end) {
    if (to - from < 3 * STEP) return null;
    start = from + Math.floor((to - from - STEP) / 2 / STEP) * STEP;
    end = start + STEP;
  }
  return [
    { opensAt: last.opensAt, closesAt: timeOf(start) },
    { opensAt: timeOf(end), closesAt: last.closesAt },
  ];
}

/** Without the break before this part of the day. */
export const removeBreak = (hours: readonly Interval[], index: number): Interval[] => [
  ...hours.slice(0, index - 1),
  { opensAt: hours[index - 1].opensAt, closesAt: hours[index].closesAt },
  ...hours.slice(index + 1),
];
