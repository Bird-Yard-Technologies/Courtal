"use client";

import { useState } from "react";

import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";

import { Button } from "../ui";
import styles from "./calendar.module.css";
import { momentOf, type CourtBooking, type PlayerChange } from "./day";
import { changesSeen } from "./schedule";

/**
 * What players did on WhatsApp or in the app that nobody at the venue has seen yet (COURTAL-332). It appears by
 * itself while the calendar is open, and a screen reader says it.
 */
export function PlayerNews({
  news,
  onSeen,
  onShow,
}: {
  news: PlayerChange[];
  onSeen: (seen: PlayerChange[]) => void;
  onShow: (booking: CourtBooking) => void;
}) {
  const t = useMessages().management;
  const language = useLanguage();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function seen(changes: PlayerChange[], show?: CourtBooking) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const outcome = await changesSeen(changes);
    setBusy(false);
    if (outcome.status === "done") onSeen(changes);
    else setFailed(true);
    // Its place on the calendar matters more than the mark, which stays when it could not be saved.
    if (show) onShow(show);
  }

  return (
    <div aria-live="polite">
      {news.length > 0 && (
        <section aria-label={t.news} aria-busy={busy || undefined} className={styles.strip}>
          <div className={styles.stripHead}>
            <p>{t.news}</p>
            {news.length > 1 && <Button onClick={() => void seen(news)}>{t.seenAll}</Button>}
          </div>
          <ul>
            {news.map((change) => {
              const { booking } = change;
              const name = booking.customerName ?? t.player;
              const text = { booked: t.newsBooked, moved: t.newsMoved, cancelled: t.newsCancelled };
              return (
                <li key={booking.id} data-change={change.change}>
                  <span>
                    <b>{name}</b>{" "}
                    {format(text[change.change], {
                      when: momentOf(booking.startsAt, language),
                      court: booking.courtName,
                    })}
                  </span>
                  {booking.status === "confirmed" && (
                    <Button
                      aria-label={format(t.showBooking, { name })}
                      onClick={() => void seen([change], booking)}
                    >
                      {t.show}
                    </Button>
                  )}
                  <Button aria-label={format(t.seenOne, { name })} onClick={() => void seen([change])}>
                    {t.seen}
                  </Button>
                </li>
              );
            })}
          </ul>
          <p role="alert" className={styles.toCallProblem}>
            {failed ? t.actionFailed : ""}
          </p>
        </section>
      )}
    </div>
  );
}
