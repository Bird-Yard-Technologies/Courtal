import type { components } from "@/lib/api/schema";
import { addDays, bucharestDate, bucharestTime } from "@/lib/dates";

import type { CourtTime, MyCourtBooking } from "../booking/booking";
import type { Venue } from "../courts/courts";
import type { Game } from "./edit";
import { LENGTHS, type LengthMinutes, type OrganiseState } from "./form";
import { organiseEntry } from "./preset";

/*
 * The court of the game in the Organise form (COURTAL-277), at a venue that takes bookings in Courtal: booked
 * together with the game, moved with it, or a court the player had already booked.
 */

export type CourtInput = components["schemas"]["GameCourtInput"];
type When = Pick<OrganiseState, "day" | "time" | "lengthMinutes">;
type Where = Pick<OrganiseState, "court" | "venueId" | "venueText" | "sportId">;

const GAME_START = /^(0[6-9]|1\d|2[0-3]):(00|30)$/;

/** What happens to a court when its game goes elsewhere without it. */
export type OldCourt = "leave" | "cancel";

/** The day, start and length of a booking, as the form has them. */
export function whenOf(court: Pick<CourtTime, "startsAt" | "endsAt">): {
  day: string;
  time: string;
  lengthMinutes: number;
} {
  return {
    day: bucharestDate(court.startsAt),
    time: bucharestTime(court.startsAt),
    lengthMinutes: Math.round((Date.parse(court.endsAt) - Date.parse(court.startsAt)) / 60_000),
  };
}

function isAt(state: When, court: Pick<CourtTime, "startsAt" | "endsAt">): boolean {
  const when = whenOf(court);
  return state.day === when.day && state.time === when.time && state.lengthMinutes === when.lengthMinutes;
}

/** Whether the form still has the game at the same venue and in the same sport. */
export function samePlace(state: Where, game: Game): boolean {
  return (
    state.court === "have" &&
    game.court === "have" &&
    state.sportId === game.sportId &&
    state.venueId === (game.venue.id ?? null) &&
    (state.venueId !== null || state.venueText.trim() === game.venue.name)
  );
}

/** The lengths a game can have on this venue's courts; none when it takes no bookings for the sport. */
export function bookableLengths(
  venue: Pick<Venue, "courtBooking"> | null | undefined,
  sportId: string,
): LengthMinutes[] {
  const courts = venue?.courtBooking;
  if (!courts?.sportIds.includes(sportId)) return [];
  return LENGTHS.filter((minutes) => courts.rules.lengthsMinutes.includes(minutes));
}

/**
 * Whether an edited game keeps its court as it is: nothing about where and when changed, or the game goes to
 * where the venue moved the court.
 */
export function keepsCourt(state: Where & When, game: Game): boolean {
  if (!game.courtBooking || !samePlace(state, game)) return false;
  const sameTime = !!game.startsAt && isAt(state, { startsAt: game.startsAt, endsAt: endOf(game) });
  return sameTime || isAt(state, game.courtBooking);
}

const endOf = (game: Game) =>
  new Date(Date.parse(game.startsAt!) + game.lengthMinutes * 60_000).toISOString();

/** My coming bookings a game here could be played on: same venue and sport, one of the form's days, no game yet. */
export function usableBookings(
  bookings: readonly MyCourtBooking[],
  state: Pick<OrganiseState, "venueId" | "sportId">,
  days: readonly string[],
): MyCourtBooking[] {
  return bookings.filter(
    (b) =>
      b.status === "confirmed" &&
      b.gameId === null &&
      state.venueId !== null &&
      b.venueId === state.venueId &&
      b.sportId === state.sportId &&
      LENGTHS.includes(b.lengthMinutes as LengthMinutes) &&
      days.includes(bucharestDate(b.startsAt)),
  );
}

/** The one of them the form has the day, the start and the length of. */
export function bookingAt(bookings: readonly MyCourtBooking[], state: When): MyCourtBooking | null {
  return bookings.find((b) => isAt(state, b)) ?? null;
}

/** The starts a game can have: from 06:00, on the hour or the half hour. A venue may also start bookings at a quarter. */
export function gameTimes(times: readonly CourtTime[]): CourtTime[] {
  return times.filter((time) => GAME_START.test(bucharestTime(time.startsAt)));
}

/** The free time the form has the start of. */
export function freeAt(times: readonly CourtTime[] | undefined, time: string | null): CourtTime | null {
  return times?.find((one) => one.priceRon !== null && bucharestTime(one.startsAt) === time) ?? null;
}

/** A game can be today or on one of the next 6 days (GameInput.day). */
const GAME_DAYS = 7;

/**
 * The first day a game can be organised on this booking, which can be a day to come (COURTAL-353); null when a game
 * cannot be there, or there is one already.
 */
export function organiseFrom(booking: MyCourtBooking, today: string): string | null {
  const { day, time, lengthMinutes } = whenOf(booking);
  if (booking.status !== "confirmed" || booking.gameId || !booking.venueId || day < today) return null;
  if (!LENGTHS.includes(lengthMinutes as LengthMinutes) || !GAME_START.test(time)) return null;
  const first = addDays(day, 1 - GAME_DAYS);
  return first > today ? first : today;
}

/** Opens Organise with a game on this booking; null when a game cannot be there today. */
export function organiseOn(booking: MyCourtBooking, today: string): string | null {
  if (!booking.venueId || organiseFrom(booking, today) !== today) return null;
  const { day, time, lengthMinutes } = whenOf(booking);
  return organiseEntry({
    court: "have",
    sportId: booking.sportId,
    venueId: booking.venueId,
    days: [day],
    slot: { time, lengthMinutes: lengthMinutes as LengthMinutes },
  });
}
