"use client";

import { useState } from "react";

import { plural } from "@/features/games/card";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { bucharestDate, bucharestTime } from "@/lib/dates";

import { Button } from "../ui";
import styles from "./calendar.module.css";
import { dayTitle, isFree, type CourtBooking, type Schedule } from "./day";
import { restoreBooking } from "./schedule";

/** The cancelled bookings of what is shown, closed until asked for, each with a way back while its time is free. */
export function CancelledBookings({
  bookings,
  schedule,
  today,
  week,
  onRestored,
  onStale,
}: {
  bookings: CourtBooking[];
  schedule: Schedule;
  today: string;
  /** Several days are shown, so each one says its day. */
  week: boolean;
  onRestored: (booking: CourtBooking) => void;
  onStale: () => void;
}) {
  const t = useMessages().management;
  const language = useLanguage();
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const [open, setOpen] = useState(false);

  async function restore(booking: CourtBooking) {
    if (busy) return;
    setBusy(booking.id);
    setProblem("");
    const outcome = await restoreBooking(booking);
    setBusy(null);
    if (outcome.status === "done") return onRestored(outcome.value);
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
            return (
              <li key={booking.id}>
                <span>
                  <b>{name}</b> {week && `${dayTitle(day, language)}, `}
                  {time}, {booking.courtName}
                  {by && `. ${by}`}
                </span>
                {day < today ? null : isFree(schedule, booking) ? (
                  <Button
                    aria-label={format(t.restoreOne, { name })}
                    aria-busy={busy === booking.id || undefined}
                    onClick={() => void restore(booking)}
                  >
                    {t.restore}
                  </Button>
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
    </details>
  );
}
