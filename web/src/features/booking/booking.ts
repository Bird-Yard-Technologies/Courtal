import { format, type Messages } from "@/i18n/messages";
import type { components } from "@/lib/api/schema";
import { bucharestDate, bucharestTime } from "@/lib/dates";

import type { Venue } from "../courts/courts";

export type MyCourtBooking = components["schemas"]["MyCourtBooking"];
export type CourtTimes = components["schemas"]["CourtTimes"];
export type CourtTime = components["schemas"]["CourtTime"];
export type CourtAlert = components["schemas"]["CourtAlert"];
export type MyPlan = components["schemas"]["MyPlan"];
type Texts = Messages["booking"];

/**
 * The free times of a venue: `?sheet=court:enjoy`, `court:enjoy:tennis`, or one hour of it, `court:enjoy:tennis:60:` and
 * its start in seconds since 1970 (COURTAL-399).
 */
export const COURT_SHEET = "court";
/** One of my bookings: `?sheet=booking:{id}`. */
export const BOOKING_SHEET = "booking";
/** The times a booking can move to: `?sheet=court-move:{id}`. */
export const MOVE_SHEET = "court-move";

/** The most days to choose from; a venue may allow bookings up to a year ahead. */
const MOST_DAYS = 60;

/** The sheet with a venue's free times, starting on a sport its courts have. */
export function courtEntry(venue: Pick<Venue, "id" | "courtBooking">, sport: string | null): string {
  return sport && venue.courtBooking?.sportIds.includes(sport)
    ? `${COURT_SHEET}:${venue.id}:${sport}`
    : `${COURT_SHEET}:${venue.id}`;
}

/** The sheet with a venue's times, at an hour I wait for. */
export function alertEntry(alert: Pick<CourtAlert, "venueId" | "sportId" | "lengthMinutes" | "startsAt">) {
  const start = Date.parse(alert.startsAt) / 1000;
  return `${COURT_SHEET}:${alert.venueId}:${alert.sportId}:${alert.lengthMinutes}:${start}`;
}

/** The hour in a sheet's parameter, "enjoy:tennis:60:1798561800"; `null` without one. */
export function hourIn(param: string | undefined): { lengthMinutes: number; startsAt: string } | null {
  const [, , length, start] = (param ?? "").split(":");
  if (!/^\d{2,3}$/.test(length ?? "") || !/^\d{1,10}$/.test(start ?? "")) return null;
  return { lengthMinutes: Number(length), startsAt: new Date(Number(start) * 1000).toISOString() };
}

/** My wait for this time, if there is one. */
export function alertFor(
  alerts: readonly CourtAlert[],
  venueId: string | undefined,
  choice: { sportId: string; lengthMinutes: number },
  startsAt: string,
): CourtAlert | undefined {
  return alerts.find(
    (alert) =>
      alert.venueId === venueId &&
      alert.sportId === choice.sportId &&
      alert.lengthMinutes === choice.lengthMinutes &&
      Date.parse(alert.startsAt) === Date.parse(startsAt),
  );
}

/** How many days a player can choose from, today included. */
export function daysToChoose(maxDaysAhead: number): number {
  return Math.min(maxDaysAhead + 1, MOST_DAYS);
}

/** The length to start on: an hour when the venue has it, otherwise its shortest. */
export function firstLength(lengths: readonly number[], wanted?: number): number {
  if (wanted && lengths.includes(wanted)) return wanted;
  return lengths.includes(60) ? 60 : lengths[0];
}

/** "19:00-20:30". */
export function span(time: Pick<CourtTime, "startsAt" | "endsAt">): string {
  return `${bucharestTime(time.startsAt)}-${bucharestTime(time.endsAt)}`;
}

/** "Tenis simplu, 18:00-19:30", or "un teren la Enjoy, 18:00-19:00". */
export function planLine(plan: MyPlan, t: Pick<Messages["booking"], "aCourtAt">): string {
  const what =
    plan.kind === "game" ? (plan.title ?? "") : format(t.aCourtAt, { venue: plan.venueName ?? "" });
  return `${what}, ${span(plan)}`;
}

/** Why the API said no, such as "slot-taken"; "" when it did not say. */
export function refusalOf(error: unknown): string {
  const type = (error as { type?: unknown } | undefined)?.type;
  return typeof type === "string" && type.includes("/problems/") ? type.split("/problems/")[1] : "";
}

/** The refusals after which the times on the screen are no longer right. */
const STALE = new Set(["slot-taken", "price-changed", "closed", "too-soon", "time-free", "time-not-offered"]);

export function timesChanged(refusal: string): boolean {
  return STALE.has(refusal);
}

export function refusalText(refusal: string, t: Texts): string {
  switch (refusal) {
    case "slot-taken":
      return t.taken;
    case "price-changed":
      return t.priceChanged;
    case "closed":
    case "too-soon":
    case "time-not-offered":
      return t.notOffered;
    case "time-free":
      return t.freeNow;
    case "too-many-alerts":
      return t.tooManyAlerts;
    case "too-many-bookings":
      return t.tooMany;
    case "app-bookings-off":
    case "venue-not-bookable":
      return t.switchedOff;
    case "too-late-to-change":
      return t.tooLate;
    case "booking-cancelled":
      return t.alreadyCancelled;
    case "booked-for-a-game":
      return t.forGameMove;
    default:
      return t.failed;
  }
}

/**
 * Whether a booking for this time could be changed after it is made: not once it is closer to its start than the
 * venue's notice.
 */
export function changeableOnce(startsAt: string, cancelNoticeMinutes: number, now: Date): boolean {
  return Date.parse(startsAt) - cancelNoticeMinutes * 60_000 >= now.getTime();
}

/** Whether I can still move or cancel it: before the venue's notice. */
export function canChange(booking: Pick<MyCourtBooking, "status" | "changeUntil">, now: Date): boolean {
  return booking.status === "confirmed" && Date.parse(booking.changeUntil) >= now.getTime();
}

/** Whether these are the booking's own time and length, so there is nothing to move. */
export function sameTime(
  booking: Pick<MyCourtBooking, "startsAt" | "lengthMinutes">,
  time: Pick<CourtTime, "startsAt">,
  lengthMinutes: number,
): boolean {
  return (
    Date.parse(booking.startsAt) === Date.parse(time.startsAt) && booking.lengthMinutes === lengthMinutes
  );
}

/** What a day has to offer: free times, only taken ones, or none at all. */
export function dayState(times: readonly CourtTime[]): "free" | "taken" | "none" {
  if (!times.length) return "none";
  return times.some((time) => time.priceRon !== null) ? "free" : "taken";
}

/** "130 RON". */
export function price(ron: number, t: Texts): string {
  return format(t.price, { amount: ron });
}

export const dayOf = (booking: Pick<MyCourtBooking, "startsAt">) => bucharestDate(booking.startsAt);

/** My booking as a calendar file, for Add to calendar (COURTAL-356). */
export const calendarUrl = (bookingId: string) => `/api/v1/me/court-bookings/${bookingId}/calendar.ics`;
