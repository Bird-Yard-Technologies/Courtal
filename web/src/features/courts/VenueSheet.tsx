"use client";

import Image from "next/image";
import { useState } from "react";

import { SPORT_IMAGES } from "@/components/cards/sport-images";
import { Button, buttonClassName, LoadFailed } from "@/components/controls";
import { openSheet, parseEntry, replaceSheet, Sheet, useSheetStack } from "@/components/sheet";
import { useMessages } from "@/i18n/client";
import type { HomeReference } from "@/lib/reference";
import { courtEntry } from "@/features/booking/booking";
import { organiseEntry } from "@/features/organise/preset";

import styles from "./courts.module.css";
import {
  bookingAction,
  bookingBadge,
  organiseSport,
  parseVenueParam,
  VENUE_SHEET,
  venueImageSport,
} from "./courts";
import { useVenue } from "./use-venues";

/** The venue sheet's parameter, kept while the sheet slides away so its content stays until it is gone. */
function useVenueParam(): string | undefined {
  const stack = useSheetStack();
  let param: string | undefined;
  for (const entry of stack) {
    const parsed = parseEntry(entry);
    if (parsed.name === VENUE_SHEET) param = parsed.param;
  }
  const [last, setLast] = useState(param);
  if (param && param !== last) setLast(param);
  return param ?? last;
}

/**
 * The venue sheet (screenshot 13-venue), opened with `?sheet=venue:{venueId}`: the venue's name and sports,
 * how it takes bookings and its address when known, the booking button when its link or phone is known, and
 * Organise a game here. It shows only what the API returns.
 */
export function VenueSheet({ reference }: { reference: HomeReference }) {
  const messages = useMessages();
  const t = messages.courts;
  const parsed = parseVenueParam(useVenueParam());
  const venue = useVenue(parsed?.venueId);
  const sport = parsed?.sport ?? null;
  const labels = Object.fromEntries(reference.sports.map((s) => [s.id, s.label]));
  // Booked here, a venue needs no other way to be booked.
  const booking = venue && !venue.courtBooking ? bookingAction(venue) : null;

  return (
    <Sheet
      name={VENUE_SHEET}
      title={venue?.name ?? t.title}
      hideTitle
      closeLabel={messages.sheet.close}
      height={78}
      footer={
        venue ? (
          <div className={styles.actions}>
            {venue.courtBooking ? (
              <Button fullWidth onClick={() => openSheet(courtEntry(venue, sport))}>
                {messages.booking.bookCourt}
              </Button>
            ) : null}
            {booking?.kind === "page" ? (
              <a
                className={buttonClassName({ fullWidth: true })}
                href={booking.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t.openBooking}
                <span className={styles.srOnly}>, {t.newTab}</span>
              </a>
            ) : null}
            {booking?.kind === "call" ? (
              <a className={buttonClassName({ fullWidth: true })} href={booking.href}>
                {t.call}
              </a>
            ) : null}
            <Button
              variant="dark"
              fullWidth
              onClick={() =>
                replaceSheet(
                  organiseEntry({ court: "have", sportId: organiseSport(venue, sport), venueId: venue.id }),
                )
              }
            >
              {t.organiseHere}
            </Button>
          </div>
        ) : undefined
      }
    >
      {venue === null || !parsed ? <LoadFailed className={styles.failed} text={t.venueFailed} /> : null}
      {venue ? (
        // Focusable, so the keyboard can scroll the sheet when it is taller than the screen: its buttons
        // stay below, outside the part that scrolls.
        <div className={styles.content} tabIndex={0} role="group" aria-label={venue.name}>
          <div className={styles.hero}>
            <Image
              src={SPORT_IMAGES[venueImageSport(venue, sport)]}
              alt=""
              className={styles.heroImage}
              sizes="(min-width: 1024px) 400px, 100vw"
              priority
            />
            <span className={styles.badge}>{bookingBadge(venue, t)}</span>
          </div>
          <div className={styles.details}>
            {/* Screen readers hear the name as the sheet's title, so it is not read twice. */}
            <p className={styles.name} aria-hidden="true">
              {venue.name}
            </p>
            {/* No tags while the team fills in the venue's sports (decision D5). */}
            {venue.sportIds.length ? (
              <ul className={styles.sports} aria-label={t.sport}>
                {venue.sportIds.map((id) => (
                  <li key={id} className={styles.sport}>
                    {labels[id] ?? id}
                  </li>
                ))}
              </ul>
            ) : null}
            <dl className={styles.rows}>
              <div className={styles.row}>
                <dt>{t.booking}</dt>
                <dd>{venue.courtBooking ? messages.booking.inCourtal : venue.bookingNote}</dd>
              </div>
              {venue.address ? (
                <div className={styles.row}>
                  <dt>{t.address}</dt>
                  <dd>{venue.address}</dd>
                </div>
              ) : null}
            </dl>
          </div>
        </div>
      ) : null}
    </Sheet>
  );
}
