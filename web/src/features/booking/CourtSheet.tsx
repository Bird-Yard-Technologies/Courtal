"use client";

import { useRef, useState } from "react";

import { Button, LoadFailed } from "@/components/controls";
import { showToast } from "@/components/chrome";
import { closeSheet, replaceSheet, Sheet, topSheet, useSheetParam } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { format } from "@/i18n/messages";
import { browserApi, csrfHeaders } from "@/lib/api/browser";
import { bucharestTime, longDate } from "@/lib/dates";
import { useMe } from "@/lib/me";
import type { HomeReference } from "@/lib/reference";
import { useNow } from "@/lib/use-now";
import { useToday } from "@/lib/use-today";

import { parseVenueParam } from "../courts/courts";
import { useVenue } from "../courts/use-venues";
import styles from "./booking.module.css";
import {
  alertFor,
  BOOKING_SHEET,
  changeableOnce,
  COURT_SHEET,
  dayOf,
  firstLength,
  hourIn,
  MOVE_SHEET,
  price,
  refusalOf,
  refusalText,
  sameTime,
  span,
  timesChanged,
  type CourtTime,
  type MyCourtBooking,
} from "./booking";
import { SameTime } from "./SameTime";
import { TimesLoading, TimesPicker, useCourtTimes, type Choice } from "./TimesPicker";
import { bookingsChanged, useBooking, useCourtAlerts } from "./use-bookings";

/**
 * A venue's free times (COURTAL-276), from "Book a court" on the venue sheet: pick a day, a length and a time, and
 * the court is booked at once. Nothing is paid here. A taken time can be waited for (COURTAL-399); the notification that
 * it is free opens this sheet at that hour.
 */
export function CourtSheet({ reference }: { reference: HomeReference }) {
  const { param, open } = useSheetParam(COURT_SHEET);
  const parsed = parseVenueParam(param);
  return (
    <TimesSheet
      // Each venue starts afresh.
      key={param}
      name={COURT_SHEET}
      open={open}
      venueId={parsed?.venueId}
      sport={parsed?.sport ?? null}
      hour={hourIn(param)}
      reference={reference}
    />
  );
}

/** The same times, to move a booking to one of them. */
export function MoveCourtSheet({ reference }: { reference: HomeReference }) {
  const { param, open } = useSheetParam(MOVE_SHEET);
  const booking = useBooking(open ? param : undefined);
  const [last, setLast] = useState(booking);
  if (booking && booking !== last) setLast(booking);
  const shown = booking ?? last;
  return (
    <TimesSheet
      key={`${param}:${shown?.id ?? ""}`}
      name={MOVE_SHEET}
      open={open}
      venueId={shown?.venueId ?? undefined}
      sport={shown?.sportId ?? null}
      moving={shown ?? undefined}
      missing={booking === null}
      reference={reference}
    />
  );
}

function TimesSheet({
  name,
  open,
  venueId,
  sport,
  hour = null,
  moving,
  missing = false,
  reference,
}: {
  name: string;
  open: boolean;
  venueId: string | undefined;
  sport: string | null;
  /** The hour to start on. */
  hour?: ReturnType<typeof hourIn>;
  moving?: MyCourtBooking;
  /** The booking to move could not be loaded. */
  missing?: boolean;
  reference: HomeReference;
}) {
  const messages = useMessages();
  const t = messages.booking;
  const language = useLanguage();
  const today = useToday();
  const clock = useNow();
  const meState = useMe();
  const mainSport = meState.status === "ready" ? meState.me.mainSport : null;
  const venue = useVenue(open ? venueId : undefined);
  const courts = venue?.courtBooking ?? null;

  const [changed, setChanged] = useState<Partial<Choice>>({});
  // The start of the time picked.
  const [picked, setPicked] = useState<string | null>(hour?.startsAt ?? null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [asked, setAsked] = useState(0);
  // One key for each booking the player means to make: sent again when an answer never came.
  const key = useRef<string | null>(null);

  const firstSport = [sport, mainSport].find((id) => id && courts?.sportIds.includes(id));
  const start = moving ?? hour;
  const choice: Choice | null =
    courts && today
      ? {
          day: changed.day ?? (start && dayOf(start) >= today ? dayOf(start) : today),
          sportId: moving?.sportId ?? changed.sportId ?? firstSport ?? courts.sportIds[0],
          lengthMinutes:
            changed.lengthMinutes ??
            firstLength(courts.rules.lengthsMinutes, (moving ?? hour)?.lengthMinutes),
        }
      : null;
  const times = useCourtTimes(open ? venueId : undefined, choice, moving?.id, asked);
  // The price as it is now.
  const found = picked
    ? times?.times.find((time) => Date.parse(time.startsAt) === Date.parse(picked))
    : undefined;
  const now = found && found.priceRon !== null ? found : null;
  // A taken one, to wait for.
  const taken = !moving && found && found.priceRon === null ? found : null;
  const alerts = useCourtAlerts(open && !moving && meState.status === "ready");
  const alertOf = (time: CourtTime) =>
    choice ? alertFor(alerts, venueId, choice, time.startsAt) : undefined;
  const waiting = taken ? alertOf(taken) : undefined;
  const unchanged = !!moving && !!now && !!choice && sameTime(moving, now, choice.lengthMinutes);

  function choose(next: Choice) {
    setChanged(next);
    setPicked(null);
    setProblem(null);
    key.current = null;
  }

  function pick(time: CourtTime) {
    setPicked(time.startsAt);
    setProblem(null);
    key.current = null;
  }

  async function send() {
    if (!choice || !now || now.priceRon === null || busy || !venueId) return;
    setBusy(true);
    setProblem(null);
    key.current ??= crypto.randomUUID();
    const time = { startsAt: now.startsAt, lengthMinutes: choice.lengthMinutes, priceRon: now.priceRon };
    try {
      const headers = await csrfHeaders();
      const { data, error } = moving
        ? await browserApi().POST("/api/v1/me/court-bookings/{bookingId}/move", {
            params: { path: { bookingId: moving.id } },
            body: time,
            headers,
          })
        : await browserApi().POST("/api/v1/me/court-bookings", {
            body: { ...time, venueId, sportId: choice.sportId, idempotencyKey: key.current },
            headers,
          });
      if (data) {
        bookingsChanged(data);
        // They may have closed the sheet meanwhile: the court is booked all the same.
        const here = topSheet()?.split(":")[0] === name;
        if (here && moving) closeSheet();
        else if (here) replaceSheet(`${BOOKING_SHEET}:${data.id}`);
        showToast(moving ? t.moved : t.booked);
        return;
      }
      const refusal = refusalOf(error);
      setProblem(refusalText(refusal, t));
      if (refusal) key.current = null;
      if (timesChanged(refusal)) {
        setPicked(null);
        setAsked((n) => n + 1);
      }
      if (moving && !timesChanged(refusal)) bookingsChanged();
    } catch {
      setProblem(t.failed);
    } finally {
      setBusy(false);
    }
  }

  /** Asks to be told when the taken time is free, or takes that back. */
  async function wait() {
    if (!choice || !taken || busy || !venueId) return;
    setBusy(true);
    setProblem(null);
    try {
      const headers = await csrfHeaders();
      const { response, error } = waiting
        ? await browserApi().DELETE("/api/v1/me/court-alerts/{alertId}", {
            params: { path: { alertId: waiting.id } },
            headers,
          })
        : await browserApi().POST("/api/v1/me/court-alerts", {
            body: {
              venueId,
              sportId: choice.sportId,
              startsAt: taken.startsAt,
              lengthMinutes: choice.lengthMinutes,
            },
            headers,
          });
      if (response.ok) {
        bookingsChanged();
        showToast(waiting ? t.waitingOff : t.waitingOn);
        return;
      }
      const refusal = refusalOf(error);
      setProblem(refusalText(refusal, t));
      if (timesChanged(refusal)) setAsked((n) => n + 1);
    } catch {
      setProblem(t.failed);
    } finally {
      setBusy(false);
    }
  }

  const failed = venue === null || missing;
  const labels = Object.fromEntries(reference.sports.map((s) => [s.id, s.label]));
  const button =
    !now || unchanged
      ? t.pickTime
      : format(moving ? t.moveFor : t.bookFor, { price: price(now.priceRon!, t) });

  return (
    <Sheet
      name={name}
      title={moving ? t.moveTitle : t.title}
      closeLabel={messages.sheet.close}
      height={92}
      footer={
        courts && !failed ? (
          <div className={styles.footer}>
            <p className={styles.summary} aria-live="polite">
              {problem ? (
                <span className={styles.problem}>{problem}</span>
              ) : now && choice && !unchanged ? (
                <>
                  <strong>
                    {longDate(choice.day, language)}, {span(now)}
                  </strong>{" "}
                  {t.payThere}
                  {clock && !changeableOnce(now.startsAt, courts.rules.cancelNoticeMinutes, clock)
                    ? ` ${t.finalOnce}`
                    : null}
                </>
              ) : taken && choice ? (
                <>
                  <strong>
                    {longDate(choice.day, language)}, {span(taken)}
                  </strong>{" "}
                  {waiting ? t.tellMeOn : t.tellMeNote}
                </>
              ) : null}
            </p>
            {now && choice && !unchanged ? (
              <SameTime
                day={choice.day}
                time={bucharestTime(now.startsAt)}
                lengthMinutes={choice.lengthMinutes}
                exceptBookingId={moving?.id}
              />
            ) : null}
            {taken ? (
              <Button
                fullWidth
                variant={waiting ? "white" : "primary"}
                disabled={busy}
                aria-busy={busy || undefined}
                onClick={() => void wait()}
              >
                {waiting ? t.stopTelling : t.tellMe}
              </Button>
            ) : (
              <Button
                fullWidth
                disabled={!now || unchanged || busy}
                aria-busy={busy || undefined}
                onClick={() => void send()}
              >
                {button}
              </Button>
            )}
          </div>
        ) : undefined
      }
    >
      {failed ? <LoadFailed className={styles.note} text={messages.courts.venueFailed} /> : null}
      {venue ? <p className={styles.venue}>{venue.name}</p> : null}
      {venue === undefined && !failed ? <TimesLoading /> : null}
      {venue && !courts ? <p className={styles.note}>{t.switchedOff}</p> : null}
      {courts && today && choice ? (
        <TimesPicker
          today={today}
          maxDaysAhead={courts.rules.maxDaysAhead}
          sports={moving ? [] : courts.sportIds.map((id) => ({ id, label: labels[id] ?? id }))}
          lengths={courts.rules.lengthsMinutes}
          choice={choice}
          onChoice={choose}
          times={times}
          picked={now ?? taken}
          onPick={pick}
          onTaken={moving ? undefined : pick}
          waiting={(time) => !!alertOf(time)}
        />
      ) : null}
    </Sheet>
  );
}
