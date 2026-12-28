"use client";

import { useState } from "react";

import { plural } from "@/features/games/card";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { bucharestDate, bucharestTime } from "@/lib/dates";

import { Button } from "../ui";
import styles from "./calendar.module.css";
import { GaveBackQuestion, moneyMoves } from "./cards";
import { dayTitle, isFree, phoneText, toReturn, type CourtBooking, type Schedule } from "./day";
import { gaveBack, restoreBooking, restoreFollowing, type Outcome } from "./schedule";

/**
 * The cancelled bookings of what is shown, closed until asked for, each with a way back while its time is free. One
 * that was paid says what there is to give back, until someone says that it was (COURTAL-349).
 */
export function CancelledBookings({
  bookings,
  schedule,
  today,
  week,
  show,
  onRestored,
  onChanged,
  onStale,
}: {
  bookings: CourtBooking[];
  schedule: Schedule;
  today: string;
  /** Several days are shown, so each one says its day. */
  week: boolean;
  /** The one the search found: the list starts open at it (COURTAL-405). */
  show?: string;
  /** `taken`: the days of the next weeks that could not come back. */
  onRestored: (bookings: CourtBooking[], taken: string[]) => void;
  onChanged: (booking: CourtBooking) => void;
  onStale: () => void;
}) {
  const t = useMessages().management;
  const language = useLanguage();
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  /** What is marked as given back, once the staff say yes, and where the keyboard goes then. */
  const [giving, setGiving] = useState<{ booking: CourtBooking; list?: HTMLElement | null } | null>(null);
  const [open, setOpen] = useState(show !== undefined);

  async function run<T>(
    booking: CourtBooking,
    call: (booking: CourtBooking) => Promise<Outcome<T>>,
    done: (value: T) => void,
  ) {
    if (busy) return;
    setBusy(booking.id);
    setProblem("");
    const outcome = await call(booking);
    setBusy(null);
    if (outcome.status === "done") return done(outcome.value);
    setProblem(
      outcome.status === "taken"
        ? format(t.taken, { court: booking.courtName })
        : outcome.status === "changed"
          ? t.changedMeanwhile
          : t.actionFailed,
    );
    if (outcome.status !== "failed") onStale();
  }

  const count = plural(
    bookings.length,
    { one: t.cancelledOne, other: t.cancelledOther, many: t.cancelledMany },
    language,
  );
  return (
    <details className={styles.strip} open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{count}</summary>
      {open && (
        <ul>
          {bookings.map((booking) => {
            const name = booking.customerName ?? t.noName;
            const day = bucharestDate(booking.startsAt);
            const time = `${bucharestTime(booking.startsAt)}-${bucharestTime(booking.endsAt)}`;
            const by = booking.changedByPlayer
              ? t.cancelledByPlayer
              : booking.changedBy && format(t.cancelledBy, { name: booking.changedBy });
            const back = format(t.lei, { n: toReturn(booking) });
            return (
              <li
                key={booking.id}
                ref={booking.id === show ? (row) => row?.scrollIntoView({ block: "nearest" }) : undefined}
              >
                <span>
                  <b>{name}</b> {week && `${dayTitle(day, language)}, `}
                  {time}, {booking.courtName}
                  {by && `. ${by}`}
                  {toReturn(booking) > 0 && (
                    <>
                      . {t.totalBack} <b>{back}</b>
                    </>
                  )}
                  {/* Who gave the money back, how and when, without bringing the booking back (COURTAL-432). */}
                  {moneyMoves(booking, t, language).map((move, i) => (
                    <small key={i}>{move}</small>
                  ))}
                </span>
                {booking.customerPhone && (
                  <a href={`tel:${booking.customerPhone}`}>{phoneText(booking.customerPhone)}</a>
                )}
                {toReturn(booking) > 0 && (
                  <Button
                    aria-label={`${format(t.gaveBack, { sum: back })}, ${name}`}
                    aria-busy={busy === booking.id || undefined}
                    onClick={(event) =>
                      setGiving({
                        booking,
                        list: event.currentTarget.closest("details")?.querySelector("summary"),
                      })
                    }
                  >
                    {format(t.gaveBack, { sum: back })}
                  </Button>
                )}
                {day < today ? null : isFree(schedule, booking) ? (
                  <>
                    <Button
                      aria-label={format(t.restoreOne, { name })}
                      aria-busy={busy === booking.id || undefined}
                      onClick={() => void run(booking, restoreBooking, (back) => onRestored([back], []))}
                    >
                      {t.restore}
                    </Button>
                    {booking.nextCancelled && (
                      <Button
                        aria-label={`${format(t.restoreAll, { n: booking.nextCancelled + 1 })}: ${name}`}
                        aria-busy={busy === booking.id || undefined}
                        onClick={() =>
                          void run(booking, restoreFollowing, (back) => onRestored(back.bookings, back.taken))
                        }
                      >
                        {format(t.restoreAll, { n: booking.nextCancelled + 1 })}
                      </Button>
                    )}
                  </>
                ) : (
                  <em>{t.timeTaken}</em>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p role="alert" className={styles.toCallProblem}>
        {problem}
      </p>
      {giving && (
        <GaveBackQuestion
          booking={giving.booking}
          open
          onCancel={() => setGiving(null)}
          onConfirm={(how) => {
            const { booking, list } = giving;
            setGiving(null);
            void run(
              booking,
              (one) => gaveBack(one, how),
              (settled) => {
                // The button goes away, so the keyboard goes to the list's own.
                list?.focus();
                onChanged(settled);
              },
            );
          }}
        />
      )}
    </details>
  );
}
