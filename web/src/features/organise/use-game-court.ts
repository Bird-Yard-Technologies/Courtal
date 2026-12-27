"use client";

import { useRef, useState } from "react";

import type { CourtTime, CourtTimes, MyCourtBooking } from "../booking/booking";
import { firstLength, refusalOf, refusalText, timesChanged } from "../booking/booking";
import { useCourtTimes } from "../booking/TimesPicker";
import { bookingsChanged, useComingBookings } from "../booking/use-bookings";
import { useVenue } from "../courts/use-venues";
import type { Messages } from "@/i18n/messages";

import {
  bookableLengths,
  bookingAt,
  freeAt,
  gameTimes,
  keepsCourt,
  samePlace,
  usableBookings,
  type CourtInput,
  type OldCourt,
} from "./court";
import type { Game } from "./edit";
import type { LengthMinutes, OrganiseState } from "./form";

export type GameCourt = {
  /** Whether the venue's courts can be booked for this game, so the form offers it. */
  offered: boolean;
  /** Whether the court is booked, or moved, with the game: the starts are the venue's free times. */
  on: boolean;
  /** The edited game's own court, if it has one. */
  has: Game["courtBooking"] | null;
  lengths: LengthMinutes[];
  lengthMinutes: LengthMinutes;
  times: CourtTimes | null | undefined;
  picked: CourtTime | null;
  /** My bookings here that a game could be played on, and the one it will be. */
  mine: MyCourtBooking[];
  using: MyCourtBooking | null;
  /** The edited game leaves its court behind: the form asks what happens to it. */
  leaving: boolean;
  old: OldCourt;
  setOld: (old: OldCourt) => void;
  /** The edited game's court goes to the picked time. */
  moving: boolean;
  /** Whether the start is missing: the one in the form is not a free time. */
  noTime: boolean;
  /** The free times are on their way. */
  loading: boolean;
  /** What to send with the game; undefined to leave its court as it is. */
  input: () => CourtInput | undefined;
  /** After the game was made or changed. */
  done: () => void;
  /** Why the court was refused, in words; null when something else was. The times are loaded again if they changed. */
  refused: (error: unknown, t: Messages["booking"]) => string | null;
};

const REFUSALS = new Set([
  "slot-taken",
  "price-changed",
  "closed",
  "too-soon",
  "too-many-bookings",
  "app-bookings-off",
  "venue-not-bookable",
  "too-late-to-change",
  "booking-cancelled",
  "booked-for-a-game",
]);

/** The court of the game in the form (see court.ts). `game` is the edited one. */
export function useGameCourt({
  open,
  state,
  game,
  days,
  signedIn,
}: {
  open: boolean;
  state: OrganiseState;
  game: Game | null | undefined;
  days: readonly string[];
  signedIn: boolean;
}): GameCourt {
  const here = open && state.court === "have";
  const venue = useVenue(here ? (state.venueId ?? undefined) : undefined);
  const has = game?.courtBooking ?? null;
  const lengths = here ? bookableLengths(venue, state.sportId) : [];
  // A court moves only at its own venue. For another one, the old booking is dealt with first.
  const offered = lengths.length > 0 && (!has || samePlace(state, game!));
  const on = offered && state.bookCourt;
  const lengthMinutes = on
    ? (firstLength(lengths, state.lengthMinutes) as LengthMinutes)
    : state.lengthMinutes;
  const when = { ...state, lengthMinutes };

  const [asked, setAsked] = useState(0);
  const loaded = useCourtTimes(
    on ? (state.venueId ?? undefined) : undefined,
    on && state.day ? { day: state.day, sportId: state.sportId, lengthMinutes } : null,
    has?.bookingId ?? undefined,
    asked,
  );
  const times = loaded && { ...loaded, times: gameTimes(loaded.times) };
  const picked = on ? freeAt(times?.times, state.time) : null;

  const coming = useComingBookings(offered && signedIn);
  const mine = offered && !has ? usableBookings(coming, state, days) : [];
  const using = on ? null : bookingAt(mine, state);

  const kept = !!game && keepsCourt(when, game);
  const leaving = !!has && !kept && !on;
  const [old, setOld] = useState<OldCourt>("leave");
  // One key for each booking they mean to make: sent again when an answer never came.
  const key = useRef<{ id: string; of: string } | null>(null);

  return {
    offered,
    on,
    has,
    lengths,
    lengthMinutes,
    times,
    picked,
    mine,
    using,
    leaving,
    old,
    setOld,
    moving: on && !!has && !kept && !!picked,
    noTime: on && !kept && !!state.day && times !== undefined && !picked,
    loading: on && !kept && !!state.day && times === undefined,
    input() {
      if (kept) return undefined;
      if (leaving) return { action: old };
      if (using) return { action: "use", bookingId: using.id };
      if (!on || !picked) return undefined;
      if (has) return { action: "move", priceRon: picked.priceRon };
      const of = [state.venueId, state.sportId, picked.startsAt, lengthMinutes, picked.priceRon].join("|");
      if (key.current?.of !== of) key.current = { id: crypto.randomUUID(), of };
      return { action: "book", priceRon: picked.priceRon, idempotencyKey: key.current.id };
    },
    done() {
      key.current = null;
      setOld("leave");
      bookingsChanged();
    },
    refused(error, t) {
      const refusal = refusalOf(error);
      if (!REFUSALS.has(refusal)) return null;
      key.current = null;
      if (timesChanged(refusal)) setAsked((n) => n + 1);
      else bookingsChanged();
      return refusalText(refusal, t);
    },
  };
}
