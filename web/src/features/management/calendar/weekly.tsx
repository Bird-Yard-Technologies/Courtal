"use client";

import { useEffect, useState } from "react";

import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { addDays } from "@/lib/dates";
import { plural } from "@/features/games/card";

import { dayText } from "../members/members";
import { TextField, TickBox } from "../ui";
import styles from "./panel.module.css";
import { checkWeeks, type BookingWeek, type WeeksCheck } from "./schedule";

/** How long the choices must stay the same before the weeks are asked for. */
const PAUSE_MS = 200;
/** A new series goes on for so many weeks after the first, until another last day is chosen. */
const WEEKS_AHEAD = 8;

/** The last day a series can have, from a week to a year after its first one. */
export const firstUntil = (date: string) => addDays(date, 7);
export const lastUntil = (date: string) => addDays(date, 366);
export const usualUntil = (date: string) => addDays(date, 7 * WEEKS_AHEAD);
export const untilFits = (date: string, until: string) =>
  until >= firstUntil(date) && until <= lastUntil(date);

/**
 * Which weeks are free for a booking that repeats, asked for again whenever the choices change. `weeks` is
 * undefined until the answer for the choices as they are now is here, and `again` asks once more.
 */
export function useWeeks(check: WeeksCheck | null) {
  const asked = check ? JSON.stringify(check) : null;
  const [answer, setAnswer] = useState<{ asked: string; weeks: BookingWeek[] | null }>();
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!asked) return;
    let current = true;
    const timer = setTimeout(() => {
      void checkWeeks(JSON.parse(asked) as WeeksCheck).then((outcome) => {
        if (current) setAnswer({ asked, weeks: outcome.status === "done" ? outcome.value.weeks : null });
      });
    }, PAUSE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [asked, turn]);
  const mine = asked && answer?.asked === asked ? answer : undefined;
  return {
    weeks: mine?.weeks ?? undefined,
    failed: mine?.weeks === null,
    again: () => setTurn((n) => n + 1),
  };
}

/** The weeks the court is taken in, by day. The first one is what the panel is about, which says so itself. */
export const takenWeeks = (weeks: readonly BookingWeek[] = []) =>
  weeks
    .slice(1)
    .filter(({ free }) => !free)
    .map(({ day }) => day);

/** Which weeks are taken, and what happens to them. */
export function TakenWeeks({
  days,
  court,
  failed,
  text,
}: {
  days: string[];
  court: string;
  failed: boolean;
  /** "weeksTaken" for a new series, "weeksTakenChange" for one that changes. */
  text: "weeksTaken" | "weeksTakenChange";
}) {
  const t = useMessages().management;
  const language = useLanguage();
  return (
    <>
      <p role="status" className={styles.note}>
        {days.length > 0 &&
          format(t[text], { court, days: days.map((day) => dayText(day, language)).join(", ") })}
      </p>
      <p role="alert" className={styles.problem}>
        {failed && t.weeksFailed}
      </p>
    </>
  );
}

/** "Se repetă săptămânal", with its last day and what will be saved. */
export function Repeats({
  repeats,
  until,
  date,
  court,
  weeks,
  failed,
  onRepeats,
  onUntil,
}: {
  repeats: boolean;
  until: string;
  /** The first week's day. */
  date: string;
  court: string;
  weeks?: BookingWeek[];
  failed: boolean;
  onRepeats: (repeats: boolean) => void;
  onUntil: (until: string) => void;
}) {
  const t = useMessages().management;
  const language = useLanguage();
  const taken = takenWeeks(weeks);
  const saved = (weeks ?? []).filter(({ day }) => !taken.includes(day));
  const last = saved.at(-1);
  return (
    <div className={styles.repeats}>
      <TickBox label={t.repeats} checked={repeats} onChange={onRepeats} />
      {repeats && (
        <>
          <TextField
            label={t.untilDay}
            type="date"
            value={until}
            min={firstUntil(date)}
            max={lastUntil(date)}
            error={
              untilFits(date, until)
                ? undefined
                : format(t.untilWrong, {
                    from: dayText(firstUntil(date), language),
                    to: dayText(lastUntil(date), language),
                  })
            }
            onChange={(event) => onUntil(event.target.value)}
          />
          <p role="status" className={styles.note}>
            {last &&
              format(t.weeksText, {
                count: format(
                  plural(saved.length, { one: t.weeksOne, other: t.weeksOther, many: t.weeksMany }, language),
                  { n: saved.length },
                ),
                day: dayText(last.day, language),
              })}
          </p>
          <TakenWeeks days={taken} court={court} failed={failed} text="weeksTaken" />
        </>
      )}
    </div>
  );
}
