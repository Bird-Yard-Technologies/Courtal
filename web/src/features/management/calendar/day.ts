import type { components } from "@/lib/api/schema";
import { addDays, bucharestDate, bucharestTime, longDate, shortDate, weekdayIndex } from "@/lib/dates";
import type { Language } from "@/lib/language";

import type { ManagedVenue } from "../venue";

/*
 * Where things are on the calendar. A time of the day is the minutes since midnight in Bucharest, 0 to
 * 1440, so it stays right when the clocks change.
 */

export type Schedule = components["schemas"]["Schedule"];
export type CourtBooking = components["schemas"]["CourtBooking"];
export type CourtBlock = components["schemas"]["CourtBlock"];
export type PlayerToCall = components["schemas"]["PlayerToCall"];
export type PlayerChange = components["schemas"]["PlayerChange"];

/** From and to a time of the day. */
export type Span = { from: number; to: number };

/** A column of the calendar: a court on a day. The day has one for each court, the week one for each day. */
export type Place = { courtId: string; date: string };

export const DAY = 24 * 60;
const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
/** The shortest booking the API takes. */
const SHORTEST = 30;
/** Shown when nothing says otherwise: every court is closed and nothing is booked. */
const PLAIN_DAY: Span = { from: 8 * 60, to: 22 * 60 };

const minutesOf = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

/** A time of the day as it is written: "09:30", and "24:00" for the end of the day. */
export function timeOf(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** A day for a title: "Joi, 6 nov", "Thursday, 6 Nov". */
export function dayTitle(date: string, language: Language): string {
  return longDate(date, language).replace(" ", ", ");
}

/** A moment: "Joi, 6 nov, 19:00". */
export function momentOf(timestamp: string, language: Language): string {
  return `${dayTitle(bucharestDate(timestamp), language)}, ${bucharestTime(timestamp)}`;
}

/** Whether nothing holds a cancelled booking's court for its time, as far as the calendar shows. */
export function isFree(schedule: Schedule, { courtId, startsAt, endsAt }: CourtBooking): boolean {
  return ![...schedule.bookings, ...schedule.blocks].some(
    (item) =>
      item.courtId === courtId &&
      Date.parse(item.startsAt) < Date.parse(endsAt) &&
      Date.parse(startsAt) < Date.parse(item.endsAt),
  );
}

/** Whether a time is one whole day or more, from midnight to midnight. */
export function wholeDay({ startsAt, endsAt }: { startsAt: string; endsAt: string }): boolean {
  const midnight = (at: string) => bucharestTime(at) === "00:00";
  return midnight(startsAt) && midnight(endsAt) && startsAt !== endsAt;
}

/** What the venue has collected for a booking, in whole lei (COURTAL-349). */
export function collectedFor({ collected: { cashRon, cardRon, otherRon } }: CourtBooking): number {
  return cashRon + cardRon + otherRon;
}

/** What is still to collect: all of it, or the difference once a paid booking costs more. */
export function dueFor(booking: CourtBooking): number {
  if (booking.paid || booking.status === "cancelled") return 0;
  return Math.max(0, booking.priceRon - collectedFor(booking));
}

/** What is to give back: the difference once a paid booking costs less, and all of it for a cancelled one. */
export function toReturn(booking: CourtBooking): number {
  return Math.max(0, collectedFor(booking) - (booking.status === "cancelled" ? 0 : booking.priceRon));
}

/**
 * What bookings bring: collected in cash, by card or without saying how, still to collect, and to give back, which
 * is part of what was collected. In whole lei.
 */
export function totalOf(bookings: readonly CourtBooking[]) {
  const total = { cash: 0, card: 0, other: 0, due: 0, back: 0 };
  for (const booking of bookings) {
    total.cash += booking.collected.cashRon;
    total.card += booking.collected.cardRon;
    total.other += booking.collected.otherRon;
    // As in the grid: nobody expects it any more from who did not come.
    if (!booking.noShow) total.due += dueFor(booking);
    total.back += toReturn(booking);
  }
  return total;
}

/** The minutes of a whole day: 23 or 25 hours when the clocks change. */
export function minutesIn(date: string): number {
  return (Date.parse(instantOf(addDays(date, 1), 0)) - Date.parse(instantOf(date, 0))) / 60_000;
}

/** How many days ahead of today the panel's list of dates goes. Players can book fewer; staff can go further. */
const DAYS_AHEAD = 90;
/** Around a day further ahead than that, the days before and after it in the list. */
const DAYS_AROUND = 30;

/**
 * The days the panel offers, given the one it opened on: from today on, and the days around that one when it is
 * further ahead than the list goes. The panel's own day is always there, also one in the past (COURTAL-322).
 */
export function dayChoices(today: string, opened: string): string[] {
  const days = new Set([opened]);
  for (let i = 0; i <= DAYS_AHEAD; i += 1) days.add(addDays(today, i));
  if (opened > addDays(today, DAYS_AHEAD)) {
    for (let i = -DAYS_AROUND; i <= DAYS_AROUND; i += 1) days.add(addDays(opened, i));
  }
  return [...days].sort();
}

/** The date an address asks for (?date=2026-12-18), or `null` when it is not one. */
export function dateFrom(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const day = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value) ? value : null;
}

/** The part of a booking or a block that is on a day, or `null` when none is. */
export function spanOn(date: string, item: { startsAt: string; endsAt: string }): Span | null {
  const at = (timestamp: string) => {
    const day = bucharestDate(timestamp);
    return day < date ? 0 : day > date ? DAY : minutesOf(bucharestTime(timestamp));
  };
  const span = { from: at(item.startsAt), to: at(item.endsAt) };
  return span.from < span.to ? span : null;
}

/** When a court is open on a day. */
export function openOn(schedule: Schedule, courtId: string, date: string): Span[] {
  const day = schedule.days.find((entry) => entry.courtId === courtId && entry.date === date);
  return (day?.hours ?? []).map(({ opensAt, closesAt }) => ({
    from: minutesOf(opensAt),
    to: minutesOf(closesAt),
  }));
}

/**
 * The hours the calendar shows, in whole hours: from the first opening to the last closing in any of its
 * columns, and further when a booking is outside them. A block only adds hours when none of it would show
 * otherwise, so closing a court for the night does not stretch the day.
 */
export function shownHours(schedule: Schedule, places: Place[]): Span {
  const on = (items: { courtId: string; startsAt: string; endsAt: string }[]) =>
    places.flatMap(({ courtId, date }) =>
      items
        .filter((item) => item.courtId === courtId)
        .map((item) => spanOn(date, item))
        .filter((span) => span !== null),
    );
  const around = (spans: Span[]): Span => ({
    from: Math.floor(Math.min(...spans.map((span) => span.from)) / 60) * 60,
    to: Math.ceil(Math.max(...spans.map((span) => span.to)) / 60) * 60,
  });

  // With every court closed it is a plain day, and not only the hours of the one booking that is left (COURTAL-380).
  const open = places.flatMap(({ courtId, date }) => openOn(schedule, courtId, date));
  let shown = around([...(open.length ? open : [PLAIN_DAY]), ...on(schedule.bookings)]);
  for (const block of on(schedule.blocks)) {
    if (block.to <= shown.from || block.from >= shown.to) shown = around([shown, block]);
  }
  return shown;
}

/** Whether a court is open for a whole time of a day, also across two opening times that touch. */
export function isOpen(schedule: Schedule, { courtId, date, from, to }: Place & Span): boolean {
  let until = from;
  for (const span of openOn(schedule, courtId, date).sort((a, b) => a.from - b.from)) {
    if (span.from <= until) until = Math.max(until, span.to);
  }
  return until >= to;
}

/** The parts of `shown` a court is closed in: before opening, the midday break, after closing. */
export function closedIn(shown: Span, open: Span[]): Span[] {
  const closed: Span[] = [];
  let from = shown.from;
  for (const span of [...open].sort((a, b) => a.from - b.from)) {
    if (span.from > from) closed.push({ from, to: Math.min(span.from, shown.to) });
    from = Math.max(from, span.to);
  }
  if (from < shown.to) closed.push({ from, to: shown.to });
  return closed;
}

/**
 * The empty spot at a time, for a new booking: it starts on the grid or right after the booking before it,
 * and is as long as a usual booking or as there is room for. `null` on a booking, and in a gap too short for
 * any booking.
 */
export function spotAt(
  minute: number,
  { taken, shown, step, length }: { taken: Span[]; shown: Span; step: number; length: number },
): Span | null {
  if (minute < shown.from || minute >= shown.to) return null;
  if (taken.some((span) => span.from <= minute && minute < span.to)) return null;
  const free = {
    from: Math.max(shown.from, ...taken.filter((span) => span.to <= minute).map((span) => span.to)),
    to: Math.min(shown.to, ...taken.filter((span) => span.from > minute).map((span) => span.from)),
  };
  const from = Math.max(free.from, Math.floor(minute / step) * step);
  const to = Math.min(free.to, from + length);
  if (to - from >= SHORTEST) return { from, to };
  return to - SHORTEST >= free.from ? { from: to - SHORTEST, to } : null;
}

/** What some days look like until their bookings arrive: the venue's courts and hours. */
export function emptySchedule(venue: ManagedVenue, dates: string[]): Schedule {
  return {
    courts: venue.courts.map(({ id, name }) => ({ id, name, active: true })),
    days: dates.flatMap((date) => {
      const weekday = WEEKDAYS[weekdayIndex(date)];
      return venue.courts.map((court) => {
        const closed = venue.closedDays.find(
          (day) => day.date === date && (day.courtId === null || day.courtId === court.id),
        );
        const { days } = court.openingHours ?? venue.openingHours;
        return {
          courtId: court.id,
          date,
          hours: closed ? [] : (days.find((day) => day.weekday === weekday)?.hours ?? []),
          closedReason: closed?.reason ?? null,
        };
      });
    }),
    bookings: [],
    blocks: [],
    playersToCall: [],
    cancelled: [],
    playerChanges: [],
  };
}

/** The seven days of the week a date is in, Monday first. */
export function weekOf(date: string): string[] {
  const monday = addDays(date, -weekdayIndex(date));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** A week for a title: "3-9 nov", and "30 nov-6 dec" across two months. */
export function weekTitle(dates: string[], language: Language): string {
  const [, firstDay, firstMonth] = shortDate(dates[0], language).split(" ");
  const [, lastDay, lastMonth] = shortDate(dates[dates.length - 1], language).split(" ");
  return firstMonth === lastMonth
    ? `${firstDay}-${lastDay} ${lastMonth}`
    : `${firstDay} ${firstMonth}-${lastDay} ${lastMonth}`;
}

/** A day above its column in the week: "Lun" and "3". */
export function weekdayAndDay(date: string, language: Language): [string, string] {
  const [weekday, day] = shortDate(date, language).split(" ");
  return [weekday, day];
}

/** A phone number as people in Romania write it, "0700 000 124". One from abroad keeps its country code. */
export function phoneText(phone: string): string {
  const local = /^\+40(\d{3})(\d{3})(\d{3})$/.exec(phone);
  return local ? `0${local[1]} ${local[2]} ${local[3]}` : phone;
}

/**
 * Whom the staff may still have to call after moving or cancelling a booking they made themselves: nobody else writes
 * to them (COURTAL-405). Often they called to ask for it, so it is only said, not kept as something to do.
 */
export function toldBy(
  text: string,
  booking: Pick<CourtBooking, "source" | "customerPhone">,
  call: string,
): string {
  return booking.source === "manual" && booking.customerPhone
    ? `${text}. ${call.replace("{phone}", phoneText(booking.customerPhone))}`
    : text;
}

/** Sentences after each other, with one full stop between them, also after one that ends in its own. */
export function sentences(...all: string[]): string {
  return all.map((one, i) => (i < all.length - 1 ? one.replace(/\.$/, "") : one)).join(". ");
}

/**
 * Whether the time a booking leaves is between blocked times on its court, as when all courts were blocked for a
 * tournament over bookings that were there: then it is free for players, and nobody meant it to be (COURTAL-413).
 */
export function leavesHole(
  booking: Pick<CourtBooking, "courtId" | "startsAt" | "endsAt">,
  blocks: readonly CourtBlock[],
): boolean {
  return blocks.some(
    (block) =>
      block.courtId === booking.courtId &&
      (Date.parse(block.endsAt) === Date.parse(booking.startsAt) ||
        Date.parse(block.startsAt) === Date.parse(booking.endsAt)),
  );
}

/**
 * A phone number as the backend saves it (`Phones`), or `null` when it is not one: "0700 000 124",
 * "+40 700 000 124" and "0040700000124" are all "+40700000124", and so are "700 000 124" and "+40 0700 000 124".
 */
export function phoneNumber(typed: string): string | null {
  const text = typed.trim();
  if (!/^[+0-9 ().\-/]{6,24}$/.test(text)) return null;
  const digits = text.replace(/\D/g, "");
  const number = text.startsWith("+")
    ? `+${digits}`
    : digits.startsWith("00")
      ? `+${digits.slice(2)}`
      : digits.startsWith("0")
        ? `+40${digits.slice(1)}`
        : /^7\d{8}$/.test(digits)
          ? `+40${digits}`
          : `+${digits}`;
  const clean = number.replace(/^\+400([237]\d{8})$/, "+40$1");
  // One digit missing or too many, as when it is typed in a hurry (COURTAL-413).
  if (clean.startsWith("+40") && !/^\+40[2-9]\d{8}$/.test(clean)) return null;
  return /^\+[1-9][0-9]{6,14}$/.test(clean) ? clean : null;
}

export type CourtMember = components["schemas"]["CourtMember"];

/** Whether the person with this number has a membership ("abonament") on a day, as the API decides it. */
export function isMember(members: readonly CourtMember[], phone: string, date: string): boolean {
  const number = phoneNumber(phone);
  return members.some(
    (member) => member.phone === number && member.firstDay <= date && date <= member.lastDay,
  );
}

/** The moment a time of the day in Bucharest is, for the API: "2026-12-18T17:00:00Z". */
export function instantOf(date: string, minutes: number): string {
  const wall = Date.parse(`${date}T00:00:00Z`) + minutes * 60_000;
  // Bucharest is two or three hours ahead. Ask what time the guess is there, and correct it, twice for the
  // nights the clocks change.
  let guess = wall - 2 * 3_600_000;
  for (let i = 0; i < 2; i += 1) {
    const at = new Date(guess).toISOString();
    guess += wall - Date.parse(`${bucharestDate(at)}T${bucharestTime(at)}:00Z`);
  }
  return new Date(guess).toISOString().replace(".000Z", "Z");
}

/** Prices, opening hours and players' bookings are on the half hour; a booking by an admin may not be. */
const PRICE_STEP = 5;

/**
 * What a booking costs, in whole RON, as the API works it out: for each part of it, the first of the venue's prices
 * that covers the court, day and hour, or else the court's own, and the first extra that does. A member pays the
 * price's own for members, where it has one.
 */
export function priceOf(
  { prices, extras }: ManagedVenue["prices"],
  court: { id: string; pricePerHourRon: number },
  date: string,
  { from, to }: Span,
  member = false,
): number {
  let total = 0;
  for (let at = from; at < to; at += PRICE_STEP) {
    // Past midnight it is the next day.
    const day = at < DAY ? date : addDays(date, 1);
    const minute = at % DAY;
    const covers = (rule: ManagedVenue["prices"]["extras"][number]) =>
      (!rule.courtIds.length || rule.courtIds.includes(court.id)) &&
      rule.weekdays.includes(WEEKDAYS[weekdayIndex(day)]) &&
      minutesOf(rule.fromTime) <= minute &&
      minute < minutesOf(rule.toTime) &&
      (!rule.firstDay || day >= rule.firstDay) &&
      (!rule.lastDay || day <= rule.lastDay);
    const price = prices.find(covers);
    const base = (member ? price?.memberPerHourRon : null) ?? price?.perHourRon ?? court.pricePerHourRon;
    const perHour = base + (extras.find(covers)?.perHourRon ?? 0);
    total += perHour * Math.min(PRICE_STEP, to - at);
  }
  return Math.ceil(total / 60);
}

/** Whether a court has a booking or a blocked time in a span of a day, apart from the one being changed. */
export function takenOn(
  schedule: Schedule,
  date: string,
  { courtId, from, to }: Span & { courtId: string },
  except?: string,
): boolean {
  return [...schedule.bookings, ...schedule.blocks].some((item) => {
    if (item.courtId !== courtId || item.id === except) return false;
    const span = spanOn(date, item);
    return span !== null && span.from < to && from < span.to;
  });
}

/**
 * The next time a booking of `length` fits, from `after` on: the first start on the grid when a court is open
 * and free for all of it, on the first such court in the venue's order, or among `courtIds`. `null` when there is none that day.
 */
export function nextFree(
  schedule: Schedule,
  date: string,
  { after, step, length, courtIds }: { after: number; step: number; length: number; courtIds?: string[] },
): (Span & { courtId: string }) | null {
  const courts = schedule.courts.filter(
    (court) => court.active && (!courtIds || courtIds.includes(court.id)),
  );
  const shown = shownHours(
    schedule,
    courts.map(({ id }) => ({ courtId: id, date })),
  );
  for (let from = Math.ceil(Math.max(after, shown.from) / step) * step; from + length <= DAY; from += step) {
    for (const court of courts) {
      const spot = { courtId: court.id, from, to: from + length };
      const open = openOn(schedule, court.id, date).some((span) => span.from <= from && spot.to <= span.to);
      if (open && !takenOn(schedule, date, spot)) return spot;
    }
  }
  return null;
}

/** The starts to choose from: the whole day on the grid, and the ones given, such as a booking's own. */
export function startOptions(step: number, keep: number[]): number[] {
  const grid = Array.from({ length: DAY / step }, (_, i) => i * step);
  return [...new Set([...grid, ...keep])].sort((a, b) => a - b);
}

/** A new booking's title: "Joi, 15:00". */
export function spotTitle(date: string, from: number, language: Language): string {
  return `${dayTitle(date, language).split(",")[0]}, ${timeOf(from)}`;
}
