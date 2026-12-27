"use client";

import { format } from "@/i18n";
import { useMessages } from "@/i18n/client";

import styles from "./calendar.module.css";
import { toReturn, totalOf, type CourtBooking } from "./day";

/**
 * What the bookings of a day bring: collected, in cash and by card, and still to collect (COURTAL-333). What was
 * collected for cancelled ones counts until it is given back (COURTAL-349).
 */
export function DayTotal({
  bookings,
  elsewhere,
  onShow,
}: {
  bookings: CourtBooking[];
  /** Bookings with money to give back on a court that is not shown. */
  elsewhere: CourtBooking[];
  onShow: (booking: CourtBooking) => void;
}) {
  const t = useMessages().management;
  const { cash, card, other, due, back } = totalOf(bookings);
  const lei = (n: number) => format(t.lei, { n });
  const parts = [
    cash > 0 && format(t.totalCash, { sum: lei(cash) }),
    card > 0 && format(t.totalCard, { sum: lei(card) }),
    // Marked as paid without saying how.
    other > 0 && cash + card > 0 && format(t.totalOther, { sum: lei(other) }),
  ].filter(Boolean);
  return (
    <div className={styles.total}>
      <span>
        {t.totalCollected} <b>{lei(cash + card + other)}</b>
        {parts.length > 0 && ` (${parts.join(", ")})`}
      </span>
      <span>
        {t.totalDue} <b>{lei(due)}</b>
      </span>
      {back > 0 && (
        <span>
          {t.totalBack} <b>{lei(back)}</b>
        </span>
      )}
      {elsewhere.map((booking) => (
        <button key={booking.id} type="button" onClick={() => onShow(booking)}>
          {booking.customerName ?? t.noName}, {booking.courtName}, {lei(toReturn(booking))}
        </button>
      ))}
    </div>
  );
}
