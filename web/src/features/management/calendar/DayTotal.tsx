"use client";

import { format } from "@/i18n";
import { useMessages } from "@/i18n/client";

import styles from "./calendar.module.css";
import { totalOf, type CourtBooking } from "./day";

/**
 * What the bookings of a day bring: collected, in cash and by card, and still to collect (COURTAL-333). What was
 * collected for cancelled ones counts until it is given back (COURTAL-349).
 */
export function DayTotal({ bookings }: { bookings: CourtBooking[] }) {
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
    <p className={styles.total}>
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
    </p>
  );
}
