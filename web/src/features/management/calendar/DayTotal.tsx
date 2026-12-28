"use client";

import { format } from "@/i18n";
import { useMessages } from "@/i18n/client";

import styles from "./calendar.module.css";
import { toReturn, totalOf, type CourtBooking } from "./day";

type Taken = { cashRon: number; cardRon: number; otherRon: number };

/**
 * What the bookings of a day bring: collected, in cash and by card, and still to collect (COURTAL-333). What was
 * collected for cancelled ones counts until it is given back (COURTAL-349).
 */
export function DayTotal({
  bookings,
  elsewhere,
  taken,
  isToday,
  onShow,
}: {
  bookings: CourtBooking[];
  /** Bookings with money to give back on a court that is not shown. */
  elsewhere: CourtBooking[];
  /** What was taken on this day, for bookings on any day (COURTAL-409). Undefined for a day that has not come. */
  taken?: Taken;
  isToday: boolean;
  onShow: (booking: CourtBooking) => void;
}) {
  const t = useMessages().management;
  const { cash, card, other, due, back } = totalOf(bookings);
  const lei = (n: number) => format(t.lei, { n });
  const ways = (sum: Taken) => {
    const parts = [
      sum.cashRon !== 0 && format(t.totalCash, { sum: lei(sum.cashRon) }),
      sum.cardRon !== 0 && format(t.totalCard, { sum: lei(sum.cardRon) }),
      // Marked as paid without saying how.
      sum.otherRon !== 0 &&
        (sum.cashRon !== 0 || sum.cardRon !== 0) &&
        format(t.totalOther, { sum: lei(sum.otherRon) }),
    ].filter(Boolean);
    return parts.length > 0 && ` (${parts.join(", ")})`;
  };
  // Only when it is not what the day's bookings say already.
  const differs = taken && (taken.cashRon !== cash || taken.cardRon !== card || taken.otherRon !== other);
  return (
    <div className={styles.total}>
      <span>
        {t.totalCollected} <b>{lei(cash + card + other)}</b>
        {ways({ cashRon: cash, cardRon: card, otherRon: other })}
      </span>
      {differs && (
        <span>
          {isToday ? t.takenToday : t.takenThatDay}{" "}
          <b>{lei(taken.cashRon + taken.cardRon + taken.otherRon)}</b>
          {ways(taken)}
        </span>
      )}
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
