"use client";

import { useState } from "react";

import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";

import { Button } from "../ui";
import styles from "./calendar.module.css";
import { momentOf, toReturn, type CourtBooking, type PlayerChange } from "./day";
import { changesSeen } from "./schedule";
import { useSmallScreen } from "./use-phone";

/**
 * What players did on WhatsApp or in the app that nobody at the venue has seen yet (COURTAL-332). It appears by
 * itself while the calendar is open, and a screen reader says it. On a phone it is one line that unfolds, so the
 * calendar keeps its room (COURTAL-352).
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
  const phone = useSmallScreen();
  const [unfolded, setUnfolded] = useState(false);
  const listed = !phone || unfolded;

  async function seen(changes: PlayerChange[], show?: CourtBooking) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const outcome = await changesSeen(changes);
    setBusy(false);
    if (outcome.status === "done") {
      // What comes later is one line again.
      if (show || changes.length === news.length) setUnfolded(false);
      onSeen(changes);
    } else setFailed(true);
    // Its place on the calendar matters more than the mark, which stays when it could not be saved.
    if (show) onShow(show);
  }

  return (
    <div aria-live="polite" className={styles.news}>
      {news.length > 0 && (
        <section aria-label={t.news} aria-busy={busy || undefined} className={styles.strip}>
          <div className={styles.stripHead}>
            {phone ? (
              <button
                type="button"
                className={styles.fold}
                aria-expanded={unfolded}
                onClick={() => setUnfolded(!unfolded)}
              >
                {t.news}: {news.length}
              </button>
            ) : (
              <p>{t.news}</p>
            )}
            {listed && news.length > 1 && <Button onClick={() => void seen(news)}>{t.seenAll}</Button>}
          </div>
          <ul hidden={!listed}>
            {news.map((change) => {
              const { booking } = change;
              const name = booking.customerName ?? t.player;
              const back = toReturn(booking);
              const text = { booked: t.newsBooked, moved: t.newsMoved, cancelled: t.newsCancelled };
              return (
                <li key={booking.id} data-change={change.change}>
                  <span>
                    <b>{name}</b>{" "}
                    {format(text[change.change], {
                      when: momentOf(booking.startsAt, language),
                      court: booking.courtName,
                    })}
                    {back > 0 && (
                      <>
                        . {t.totalBack} <b>{format(t.lei, { n: back })}</b>
                      </>
                    )}
                  </span>
                  {/* A cancelled one too when it was paid: its money waits in the day's cancelled bookings. */}
                  {(booking.status === "confirmed" || back > 0) && (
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
