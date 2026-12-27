"use client";

import { plural } from "@/features/games/card";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { addDays, bucharestDate, bucharestTime } from "@/lib/dates";

import { dayText } from "../members/members";
import { ChoiceRow, TextField, TickBox } from "../ui";
import type { CourtBlock } from "./day";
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

/** What is taken, day by day, with its hours on each court: they stay as they are. */
export function takenDays(
  times: readonly BlockTime[],
): { day: string; courts: { courtId: string; hours: string[] }[] }[] {
  const days = new Map<string, Map<string, string[]>>();
  for (const { day, courtId, startsAt, endsAt, free } of times) {
    if (free) continue;
    const courts = days.get(day) ?? new Map<string, string[]>();
    const end = bucharestTime(endsAt);
    const hours = `${bucharestTime(startsAt)}-${end === "00:00" ? "24:00" : end}`;
    days.set(day, courts.set(courtId, [...(courts.get(courtId) ?? []), hours]));
  }
  return [...days].map(([day, courts]) => ({
    day,
    courts: [...courts].map(([courtId, hours]) => ({ courtId, hours })),
  }));
}

/** How many times the block comes back: once for each court and day, also when a booking cuts it in parts. */
export const blockedCount = (times: readonly BlockTime[]) =>
  new Set(times.filter(({ free }) => free).map(({ day, courtId }) => `${day} ${courtId}`)).size;

/**
 * The blocked times left once this one is opened: without its other parts on that court and day, saved around a
 * booking, and with `following` without the rest of its series from that day on.
 */
export function withoutBlock(blocks: readonly CourtBlock[], gone: CourtBlock, following = false) {
  const day = bucharestDate(gone.startsAt);
  return blocks.filter((one) => {
    if (one.id === gone.id) return false;
    if (!gone.seriesId || one.seriesId !== gone.seriesId) return true;
    const its = bucharestDate(one.startsAt);
    return following ? its < day : its !== day || one.courtId !== gone.courtId;
  });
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
  const free = blockedCount(times ?? []);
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
            {taken.map(({ day, courts: held }) => (
              <li key={day}>
                {dayText(day, language)}:{" "}
                {held
                  .map(
                    ({ courtId, hours }) =>
                      `${courts.find(({ id }) => id === courtId)?.name} (${hours.join(", ")})`,
                  )
                  .join(", ")}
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
