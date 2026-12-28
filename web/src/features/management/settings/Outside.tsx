"use client";

import Link from "next/link";

import { plural } from "@/features/games/card";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import type { components } from "@/lib/api/schema";
import { bucharestDate, bucharestTime, longDate } from "@/lib/dates";

import { Button } from "../ui";
import styles from "./settings.module.css";

export type BookingsOutside = components["schemas"]["BookingsOutside"];

/** The bookings that new hours or a closed day leave outside. They stay, so someone has to look at them. */
export function Outside({ outside, onClose }: { outside: BookingsOutside; onClose: () => void }) {
  const t = useMessages().venueSettings;
  const language = useLanguage();
  return (
    <section role="status" className={styles.outside}>
      <h2>
        {format(
          plural(outside.count, { one: t.outsideOne, other: t.outsideOther, many: t.outsideMany }, language),
          { n: outside.count },
        )}
      </h2>
      <p>{t.outsideText}</p>
      <BookingLinks {...outside} />
      <Button onClick={onClose}>{t.understood}</Button>
    </section>
  );
}

/** Each booking with the way to its day in the calendar, and how many more there are. */
export function BookingLinks({ count, bookings }: BookingsOutside) {
  const messages = useMessages();
  const language = useLanguage();
  const more = count - bookings.length;
  return (
    <>
      <ul>
        {bookings.map((booking) => (
          <li key={booking.id}>
            <Link href={`/?date=${bucharestDate(booking.startsAt)}`}>
              {longDate(bucharestDate(booking.startsAt), language)},{" "}
              {`${bucharestTime(booking.startsAt)}-${bucharestTime(booking.endsAt)}`}
            </Link>
            , {booking.courtName}, {booking.customerName ?? messages.management.noName}
          </li>
        ))}
      </ul>
      {more > 0 && <p>{format(messages.venueSettings.outsideMore, { n: more })}</p>}
    </>
  );
}
