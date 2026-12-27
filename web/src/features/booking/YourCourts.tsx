"use client";

import { openSheet } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { longDate } from "@/lib/dates";

import styles from "./booking.module.css";
import { BOOKING_SHEET, dayOf, span } from "./booking";
import { useComingBookings } from "./use-bookings";

/** "Your courts" on the Games tab (COURTAL-276): the coming bookings, soonest first. Not there when there are none. */
export function YourCourts({ enabled }: { enabled: boolean }) {
  const t = useMessages().booking;
  const language = useLanguage();
  const bookings = useComingBookings(enabled);
  if (!bookings.length) return null;
  return (
    <section aria-labelledby="your-courts" className={styles.section}>
      <h2 id="your-courts" className="text-section-title">
        {t.yourCourts}
      </h2>
      <ul className={styles.bookings}>
        {bookings.map((booking) => (
          <li key={booking.id}>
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
          </li>
        ))}
      </ul>
    </section>
  );
}
