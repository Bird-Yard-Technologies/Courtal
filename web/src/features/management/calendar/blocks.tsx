"use client";

import { plural } from "@/features/games/card";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { addDays } from "@/lib/dates";

import { dayText } from "../members/members";
import { ChoiceRow, TextField, TickBox } from "../ui";
import styles from "./panel.module.css";
import { checkBlockSeries, type BlockSeriesInput, type BlockTime } from "./schedule";
import { useAnswer } from "./weekly";

/** How often a blocked time comes back: not at all, every day or every week. */
export type Every = "no" | "day" | "week";

/** The furthest last day the API takes, after the first one. */
const MOST = { day: 62, week: 366 };

export const firstLast = (every: Every, date: string) => addDays(date, every === "week" ? 7 : 1);
export const lastLast = (every: Every, date: string) =>
  addDays(date, every === "week" ? MOST.week : MOST.day);
/** A weekend for one that goes on every day, and two months of weeks. */
export const usualLast = (every: Every, date: string) => addDays(date, every === "week" ? 56 : 1);
export const lastFits = (every: Every, date: string, until: string) =>
  until >= firstLast(every, date) && until <= lastLast(every, date);

const answerOf = async (body: BlockSeriesInput) => {
  const outcome = await checkBlockSeries(body);
  return outcome.status === "done" ? outcome.value.times : null;
};

/** Which times of a series are free, asked for again whenever the choices change. */
export const useBlockTimes = (body: BlockSeriesInput | null) => useAnswer(body, answerOf);

/** The taken times, day by day: "Mar 29 dec" and the courts. */
export function takenDays(times: readonly BlockTime[]): { day: string; courtIds: string[] }[] {
  const days = new Map<string, string[]>();
  for (const { day, courtId, free } of times) {
    if (!free) days.set(day, [...(days.get(day) ?? []), courtId]);
  }
  return [...days].map(([day, courtIds]) => ({ day, courtIds }));
}

/** A new blocked time on every court, every day or every week, with what stays as it is because it is taken. */
export function BlockRepeats({
  every,
  until,
  date,
  allCourts,
  courts,
  times,
  failed,
  onEvery,
  onUntil,
  onAllCourts,
}: {
  every: Every;
  until: string;
  /** The first day. */
  date: string;
  allCourts: boolean;
  courts: { id: string; name: string }[];
  times?: BlockTime[];
  failed: boolean;
  onEvery: (every: Every) => void;
  onUntil: (until: string) => void;
  onAllCourts: (all: boolean) => void;
}) {
  const t = useMessages().management;
  const language = useLanguage();
  const taken = takenDays(times ?? []);
  const free = (times ?? []).filter((time) => time.free).length;
  return (
    <div className={styles.repeats}>
      {courts.length > 1 && <TickBox label={t.allCourts} checked={allCourts} onChange={onAllCourts} />}
      <ChoiceRow
        label={t.repeat}
        fit={false}
        options={[
          { value: "no", label: t.repeatNo },
          { value: "day", label: t.repeatDay },
          { value: "week", label: t.repeatWeek },
        ]}
        value={every}
        onChange={onEvery}
      />
      {every !== "no" && (
        <TextField
          label={t.untilDay}
          type="date"
          value={until}
          min={firstLast(every, date)}
          max={lastLast(every, date)}
          error={
            lastFits(every, date, until)
              ? undefined
              : format(t.untilWrong, {
                  from: dayText(firstLast(every, date), language),
                  to: dayText(lastLast(every, date), language),
                })
          }
          onChange={(event) => onUntil(event.target.value)}
        />
      )}
      <div role="status" className={styles.takenDays}>
        {times && (
          <p className={styles.note}>
            {free === 0
              ? t.blocksNone
              : plural(free, { one: t.blocksOne, other: t.blocksOther, many: t.blocksMany }, language)}
            {free > 0 && taken.length > 0 && ` ${t.blocksTaken}`}
          </p>
        )}
        {taken.length > 0 && (
          <ul>
            {taken.map(({ day, courtIds }) => (
              <li key={day}>
                {dayText(day, language)}:{" "}
                {courtIds.map((id) => courts.find((court) => court.id === id)?.name).join(", ")}
              </li>
            ))}
          </ul>
        )}
      </div>
      <p role="alert" className={styles.problem}>
        {failed && t.weeksFailed}
      </p>
    </div>
  );
}
