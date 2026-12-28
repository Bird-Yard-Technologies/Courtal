"use client";

import Image from "next/image";
import { useState } from "react";

import { CardPlaceholders } from "@/components/cards";
import { SPORT_IMAGES } from "@/components/cards/sport-images";
import { ConfirmDialog, showToast } from "@/components/chrome";
import { Button, buttonClassName, LoadFailed } from "@/components/controls";
import { openSheet, Sheet, useSheetParam } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { format } from "@/i18n/messages";
import { browserApi, csrfHeaders } from "@/lib/api/browser";
import { bucharestDate, bucharestTime, fullDate, longDate, spokenDate } from "@/lib/dates";
import { useNow } from "@/lib/use-now";
import { useToday } from "@/lib/use-today";

import { bookingAction, venueImageSport } from "../courts/courts";
import { useVenue } from "../courts/use-venues";
import { GAME_SHEET } from "../game/GameSheet";
import { mapsUrl } from "../invite/invite";
import { organiseFrom, organiseOn } from "../organise/court";
import styles from "./booking.module.css";
import {
  BOOKING_SHEET,
  calendarUrl,
  canChange,
  dayOf,
  MOVE_SHEET,
  price,
  refusalOf,
  refusalText,
  span,
  type MyCourtBooking,
} from "./booking";
import { bookingsChanged, useBooking } from "./use-bookings";

/** One of my court bookings (COURTAL-276): when, which court and what it costs, with moving and cancelling it. */
export function BookingSheet() {
  const messages = useMessages();
  const t = messages.booking;
  const language = useLanguage();
  const { param, open } = useSheetParam(BOOKING_SHEET);
  const booking = useBooking(open ? param : undefined);
  const [last, setLast] = useState(booking);
  if (booking !== undefined && booking !== last) setLast(booking);
  // Kept while the sheet slides away.
  const shown = open ? booking : last;
  const now = useNow();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  async function cancel(b: MyCourtBooking) {
    setAsking(false);
    setBusy(true);
    try {
      const { data, error } = await browserApi().POST("/api/v1/me/court-bookings/{bookingId}/cancel", {
        params: { path: { bookingId: b.id } },
        headers: await csrfHeaders(),
      });
      if (data) {
        bookingsChanged(data);
        showToast(t.cancelled);
      } else {
        bookingsChanged();
        showToast(refusalText(refusalOf(error), t));
      }
    } catch {
      showToast(t.failed);
    } finally {
      setBusy(false);
    }
  }

  const changeable = !!shown && !!now && canChange(shown, now);
  return (
    <Sheet
      name={BOOKING_SHEET}
      title={t.yourBooking}
      hideTitle
      closeLabel={messages.sheet.close}
      height={82}
      footer={
        shown && changeable ? (
          <div className={styles.footer}>
            {shown.gameId ? (
              <Button fullWidth onClick={() => openSheet(`${GAME_SHEET}:${shown.gameId}`)}>
                {t.openGame}
              </Button>
            ) : shown.venueId ? (
              <Button variant="dark" fullWidth onClick={() => openSheet(`${MOVE_SHEET}:${shown.id}`)}>
                {t.move}
              </Button>
            ) : null}
            <button type="button" className={styles.cancel} disabled={busy} onClick={() => setAsking(true)}>
              {t.cancel}
            </button>
          </div>
        ) : undefined
      }
    >
      {open && shown === undefined ? <CardPlaceholders count={1} /> : null}
      {shown === null ? <LoadFailed className={styles.note} text={t.bookingFailed} /> : null}
      {shown && now ? <Details booking={shown} now={now} changeable={changeable} /> : null}
      {shown ? (
        <ConfirmDialog
          open={asking}
          title={t.cancelTitle}
          body={
            shown.gameId
              ? t.cancelGameBody
              : format(t.cancelBody, { when: `${longDate(dayOf(shown), language)}, ${span(shown)}` })
          }
          cancelLabel={t.keep}
          confirmLabel={t.cancel}
          onCancel={() => setAsking(false)}
          onConfirm={() => void cancel(shown)}
        />
      ) : null}
    </Sheet>
  );
}

function Details({ booking, now, changeable }: { booking: MyCourtBooking; now: Date; changeable: boolean }) {
  const messages = useMessages();
  const t = messages.booking;
  const language = useLanguage();
  const venue = useVenue(booking.venueId ?? undefined);
  const call = venue?.phone
    ? bookingAction({ bookingMethod: "phone", bookingUrl: null, phone: venue.phone })
    : null;
  const over = Date.parse(booking.endsAt) <= now.getTime();
  const until = booking.changeUntil;
  const today = useToday();
  const organise = over || !today ? null : organiseOn(booking, today);
  const later = organise || over || !today ? null : organiseFrom(booking, today);
  const status =
    booking.status === "cancelled"
      ? booking.cancelledBy === "venue"
        ? t.cancelledByVenue
        : t.cancelledByMe
      : over
        ? t.over
        : t.confirmed;

  return (
    // With no button in it, the keyboard still has to be able to scroll it.
    <div className={styles.content} tabIndex={0} role="group" aria-label={t.yourBooking}>
      <div className={styles.hero} data-off={booking.status === "cancelled" || undefined}>
        <Image
          src={SPORT_IMAGES[venueImageSport({ sportIds: [booking.sportId] }, null)]}
          alt=""
          className={styles.heroImage}
          sizes="(min-width: 1024px) 400px, 100vw"
          priority
        />
        <span className={styles.badge}>{status}</span>
      </div>
      <p className={styles.when}>
        {fullDate(dayOf(booking), language)}, <span className={styles.span}>{span(booking)}</span>
      </p>
      <p className={styles.venue}>{booking.venueName}</p>
      <dl className={styles.rows}>
        <div className={styles.row}>
          <dt>{t.court}</dt>
          <dd>{booking.courtName}</dd>
        </div>
        <div className={styles.row}>
          <dt>{booking.member ? t.memberPrice : t.priceLabel}</dt>
          <dd>{price(booking.priceRon, t)}</dd>
        </div>
        {venue?.address ? (
          <div className={styles.row}>
            <dt>{messages.courts.address}</dt>
            <dd>{venue.address}</dd>
          </div>
        ) : null}
      </dl>
      {booking.status === "confirmed" && !over ? (
        <p className={styles.note}>
          {booking.paid ? t.paid : t.payThere}{" "}
          {!changeable
            ? t.tooLate
            : format(booking.gameId ? t.forGameMove : t.changeUntil, {
                when: `${spokenDate(bucharestDate(until), language)}, ${bucharestTime(until)}`,
              })}
        </p>
      ) : null}
      {booking.status === "cancelled" && booking.paid && booking.priceRon > 0 ? (
        <p className={styles.note}>{t.paidCancelled}</p>
      ) : null}
      {organise ? (
        <Button variant="white" fullWidth className={styles.organise} onClick={() => openSheet(organise)}>
          {t.organiseHere}
        </Button>
      ) : later ? (
        <p className={styles.note}>{format(t.organiseLater, { day: spokenDate(later, language) })}</p>
      ) : null}
      {booking.status === "confirmed" && !over ? (
        <>
          {/* A game has its own event, with the people in it. */}
          {booking.gameId ? null : (
            <a
              className={buttonClassName({ variant: "white", fullWidth: true })}
              href={calendarUrl(booking.id)}
              download
            >
              {messages.gameSheet.addToCalendar}
            </a>
          )}
          <a
            className={buttonClassName({ variant: "white", fullWidth: true })}
            href={mapsUrl(booking.venueName, venue?.address ?? venue?.place?.name ?? "Cluj-Napoca")}
            target="_blank"
            rel="noopener noreferrer"
          >
            {messages.courts.directions}
            <span className={styles.srOnly}>, {messages.courts.newTab}</span>
          </a>
        </>
      ) : null}
      {booking.status === "confirmed" && !over && !changeable && call ? (
        <a className={buttonClassName({ variant: "white", fullWidth: true })} href={call.href}>
          {messages.courts.call}
        </a>
      ) : null}
    </div>
  );
}
