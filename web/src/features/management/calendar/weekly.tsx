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
 * What the API says about the choices, asked for again whenever they change. `answer` is undefined until the one
 * for the choices as they are now is here, and `again` asks once more. `ask` must stay the same function.
 */
export function useAnswer<Body, Answer>(body: Body | null, ask: (body: Body) => Promise<Answer | null>) {
  const asked = body ? JSON.stringify(body) : null;
  const [got, setGot] = useState<{ asked: string; answer: Answer | null }>();
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!asked) return;
    let current = true;
    const timer = setTimeout(() => {
      void ask(JSON.parse(asked) as Body).then((answer) => {
        if (current) setGot({ asked, answer });
      });
    }, PAUSE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [asked, turn, ask]);
  const mine = asked && got?.asked === asked ? got : undefined;
  return {
    answer: mine?.answer ?? undefined,
    failed: mine?.answer === null,
    again: () => setTurn((n) => n + 1),
  };
}

const weeksOf = async (check: WeeksCheck): Promise<BookingWeek[] | null> => {
  const outcome = await checkWeeks(check);
  return outcome.status === "done" ? outcome.value.weeks : null;
};

/** Which weeks are free for a booking that repeats. */
export function useWeeks(check: WeeksCheck | null) {
  const { answer, ...rest } = useAnswer(check, weeksOf);
  return { weeks: answer, ...rest };
}

/** The weeks the court is taken in, by day. The first one is what the panel is about, which says so itself. */
export const takenWeeks = (weeks: readonly BookingWeek[] = []) =>
  weeks
    .slice(1)
    .filter(({ free }) => !free)
    .map(({ day }) => day);

/** The weeks the court is closed in, but not taken. The first one is said by the panel itself. */
export const closedWeeks = (weeks: readonly BookingWeek[] = []) =>
  weeks
    .slice(1)
    .filter(({ free, open }) => free && !open)
    .map(({ day }) => day);

/** Which weeks are taken, and what happens to them, and in which the court is closed. */
export function TakenWeeks({
  days,
  closed,
  court,
  failed,
  text,
}: {
  days: string[];
  closed: string[];
  court: string;
  failed: boolean;
  /** "weeksTaken" for a new series, "weeksTakenChange" for one that changes. */
  text: "weeksTaken" | "weeksTakenChange";
}) {
  const t = useMessages().management;
  const language = useLanguage();
  const said = days.length === 1 ? t[`${text}One`] : t[text];
  return (
    <>
      <p role="status" className={styles.note}>
        {days.length > 0 &&
          format(said, { court, days: days.map((day) => dayText(day, language)).join(", ") })}
      </p>
      <p role="status" className={styles.note}>
        {closed.length > 0 &&
          format(t.weeksClosed, { court, days: closed.map((day) => dayText(day, language)).join(", ") })}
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
          <TakenWeeks
            days={taken}
            closed={closedWeeks(weeks)}
            court={court}
            failed={failed}
            text="weeksTaken"
          />
        </>
      )}
    </div>
  );
}
