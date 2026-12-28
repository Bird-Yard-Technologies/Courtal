"use client";

import { useState } from "react";

import { openSheet } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { format } from "@/i18n/messages";
import { longDate } from "@/lib/dates";

import styles from "./booking.module.css";
import { BOOKING_SHEET, dayOf, span, type MyCourtBooking } from "./booking";
import { useComingBookings } from "./use-bookings";

/** How many show at first, so the games below stay in sight. */
const SHOWN = 2;

/**
 * "Your courts", first on the Games tab (COURTAL-276, COURTAL-385): the coming bookings, soonest first. Not there
 * when there are none.
 */
export function YourCourts({ enabled }: { enabled: boolean }) {
  const t = useMessages().booking;
  const bookings = useComingBookings(enabled);
  const [all, setAll] = useState(false);
  if (!bookings.length) return null;
  const shown = all ? bookings : bookings.slice(0, SHOWN);
  return (
    <section aria-labelledby="your-courts" className={styles.section}>
      <h2 id="your-courts" className="text-section-title">
        {t.yourCourts}
      </h2>
      <ul className={styles.bookings}>
        {shown.map((booking) => (
          <li key={booking.id}>
            <BookingRow booking={booking} />
          </li>
        ))}
      </ul>
      {shown.length < bookings.length ? (
        <button type="button" className={styles.showAll} onClick={() => setAll(true)}>
          {format(t.showAll, { n: bookings.length })}
        </button>
      ) : null}
    </section>
  );
}

/** Your next court, on Home (COURTAL-385). One booked for a game is left out: the game's card shows it. */
export function NextCourt({ enabled }: { enabled: boolean }) {
  const t = useMessages().booking;
  const next = useComingBookings(enabled).find((booking) => !booking.gameId);
  if (!next) return null;
  return (
    <section aria-labelledby="next-court" className={styles.section}>
      <h2 id="next-court" className="text-section-title">
        {t.nextCourt}
      </h2>
      <div className={styles.bookings}>
        <BookingRow booking={next} />
      </div>
    </section>
  );
}

function BookingRow({ booking }: { booking: MyCourtBooking }) {
  const language = useLanguage();
  return (
    <button
      type="button"
      className={styles.bookingRow}
      onClick={() => openSheet(`${BOOKING_SHEET}:${booking.id}`)}
    >
      <span className={styles.bookingWhen}>
        {longDate(dayOf(booking), language)}, <span className={styles.span}>{span(booking)}</span>
      </span>
      <span className={styles.bookingWhere}>
        {booking.venueName}, {booking.courtName}
      </span>
    </button>
  );
}
