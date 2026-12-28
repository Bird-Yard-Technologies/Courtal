"use client";

import { useRef } from "react";

import { Chip, DayButton, LoadFailed, RowArrows, SegmentedControl, TimeTile } from "@/components/controls";
import { useLanguage, useMessages } from "@/i18n/client";
import { format } from "@/i18n/messages";
import { browserApi } from "@/lib/api/browser";
import { bucharestTime, daysFrom, fullDate, spokenDate } from "@/lib/dates";
import { must, useLoaded } from "@/lib/use-loaded";

import styles from "./booking.module.css";
import { dayState, daysToChoose, price, type CourtTime, type CourtTimes } from "./booking";

export type Choice = { day: string; sportId: string; lengthMinutes: number };

/** A venue's free and taken times for a day, sport and length. `null` when they could not be loaded. */
export function useCourtTimes(
  venueId: string | undefined,
  choice: Choice | null,
  moving: string | undefined,
  version: number,
): CourtTimes | null | undefined {
  const key =
    venueId && choice
      ? [venueId, choice.day, choice.sportId, choice.lengthMinutes, moving ?? ""].join("|")
      : null;
  return useLoaded(
    key,
    async () => {
      const { data } = await browserApi().GET("/api/v1/venues/{venueId}/court-times", {
        params: { path: { venueId: venueId! }, query: { ...choice!, moving } },
      });
      return must(data);
    },
    version,
  );
}

/**
 * The day, the length and the time of a court booking (COURTAL-276): the days in a row, then every start of the day
 * with its price. Taken times stay in their place, faded and marked, so the day reads as the club's own calendar.
 */
export function TimesPicker({
  today,
  maxDaysAhead,
  sports,
  lengths,
  choice,
  onChoice,
  times,
  picked,
  onPick,
  onTaken,
  waiting,
}: {
  today: string;
  maxDaysAhead: number;
  /** The sports to choose from; none are shown when there is one. */
  sports: readonly { id: string; label: string }[];
  lengths: readonly number[];
  choice: Choice;
  onChoice: (choice: Choice) => void;
  times: CourtTimes | null | undefined;
  picked: CourtTime | null;
  onPick: (time: CourtTime) => void;
  /** Picking a taken time, to be told when it is free (COURTAL-399); without it they cannot be picked. */
  onTaken?: (time: CourtTime) => void;
  /** Whether I wait for this time. */
  waiting?: (time: CourtTime) => boolean;
}) {
  const t = useMessages().booking;
  const language = useLanguage();
  const days = useRef<HTMLDivElement>(null);

  return (
    <div className={styles.picker}>
      {sports.length > 1 ? (
        <div className={styles.scroller} role="group" aria-label={t.sport}>
          {sports.map((sport) => (
            <Chip
              key={sport.id}
              pressed={sport.id === choice.sportId}
              onClick={() => onChoice({ ...choice, sportId: sport.id })}
            >
              {sport.label}
            </Chip>
          ))}
        </div>
      ) : null}

      <div className={styles.days}>
        <div ref={days} className={styles.scroller} role="group" aria-label={t.day}>
          {daysFrom(today, daysToChoose(maxDaysAhead), language).map((day) => (
            <DayButton
              key={day.date}
              weekday={day.initial}
              day={day.day}
              label={day.label}
              pressed={day.date === choice.day}
              onClick={() => onChoice({ ...choice, day: day.date })}
            />
          ))}
        </div>
        <RowArrows row={days} previous={t.earlierDays} next={t.laterDays} />
      </div>

      {lengths.length > 1 ? (
        <SegmentedControl
          label={t.length}
          value={String(choice.lengthMinutes)}
          onChange={(value) => onChoice({ ...choice, lengthMinutes: Number(value) })}
          options={lengths.map((minutes) => ({
            value: String(minutes),
            label: format(t.minutes, { minutes }),
          }))}
        />
      ) : null}

      <section aria-labelledby="court-times-day" aria-busy={times === undefined || undefined}>
        <h3 id="court-times-day" className={styles.dayTitle}>
          {fullDate(choice.day, language)}
        </h3>
        {times?.memberUntil ? (
          <p className={styles.note}>
            {format(t.memberPrices, { date: spokenDate(times.memberUntil, language) })}
          </p>
        ) : null}
        {onTaken && times?.times.some((time) => time.priceRon === null) ? (
          <p className={styles.note}>{t.takenHint}</p>
        ) : null}
        <TimesList times={times} picked={picked} onPick={onPick} onTaken={onTaken} waiting={waiting} />
      </section>
    </div>
  );
}

/** Grey tiles where the times are on their way (COURTAL-385), for a slow connection. */
export function TimesLoading() {
  const t = useMessages().booking;
  return (
    <div role="status" className={styles.times}>
      <span className={styles.srOnly}>{t.loadingTimes}</span>
      {Array.from({ length: 12 }, (_, i) => (
        <span key={i} className={styles.loadingTile} aria-hidden="true" />
      ))}
    </div>
  );
}

/** Every start of the day with its price; taken ones are marked, and never by whom. */
export function TimesList({
  times,
  picked,
  onPick,
  onTaken,
  waiting,
}: {
  times: CourtTimes | null | undefined;
  picked: CourtTime | null;
  onPick: (time: CourtTime) => void;
  onTaken?: (time: CourtTime) => void;
  waiting?: (time: CourtTime) => boolean;
}) {
  const t = useMessages().booking;
  const state = times ? dayState(times.times) : null;
  return (
    <>
      <div aria-live="polite">
        {times === null ? <LoadFailed className={styles.note} text={t.timesFailed} /> : null}
        {state === "none" ? <p className={styles.note}>{t.noTimes}</p> : null}
        {state === "taken" ? <p className={styles.note}>{t.allTaken}</p> : null}
      </div>
      {times === undefined ? <TimesLoading /> : null}
      {times && state !== "none" ? (
        <ul className={styles.times}>
          {times.times.map((time) => (
            <li key={time.startsAt}>
              <TimeTile
                title={bucharestTime(time.startsAt)}
                detail={
                  time.priceRon !== null
                    ? price(time.priceRon, t)
                    : waiting?.(time)
                      ? t.waitingTile
                      : t.takenTile
                }
                className={time.priceRon === null ? styles.taken : undefined}
                pressed={picked?.startsAt === time.startsAt}
                disabled={time.priceRon === null && !onTaken}
                onClick={() => (time.priceRon === null ? onTaken?.(time) : onPick(time))}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
