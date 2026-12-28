"use client";

import { useId, useState } from "react";

import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";

import { Button, ChoiceRow, IconButton, ListField } from "../ui";
import {
  addBreak,
  choicesFor,
  endsAfter,
  everyDay,
  openHours,
  removeBreak,
  sameEveryDay,
  setDay,
  setTime,
  weekdayName,
  type Day,
  type Interval,
} from "./hours";
import styles from "./settings.module.css";

/** The hours of a week: one line when every day is the same, which is how it starts, or a line for each day. */
export function HoursEditor({ days, onChange }: { days: Day[]; onChange: (days: Day[]) => void }) {
  const t = useMessages().venueSettings;
  const language = useLanguage();
  const [chosen, setChosen] = useState(false);
  const each = chosen || !sameEveryDay(days);
  return (
    <div className={styles.hours}>
      <ChoiceRow
        label={t.whichDays}
        options={[
          { value: "same", label: t.everyDay },
          { value: "each", label: t.eachDay },
        ]}
        value={each ? "each" : "same"}
        onChange={(next) => {
          setChosen(next === "each");
          if (next === "same") onChange(everyDay(days, openHours(days)));
        }}
      />
      {each ? (
        days.map(({ weekday, hours }) => {
          const name = weekdayName(weekday, language);
          return (
            <DayHours
              key={weekday}
              name={name}
              hours={hours}
              onOpen={(open) => onChange(setDay(days, weekday, open ? openHours(days) : []))}
              onChange={(next) => onChange(setDay(days, weekday, next))}
            />
          );
        })
      ) : (
        <DayHours
          name={t.everyDay}
          hours={openHours(days)}
          onChange={(next) => onChange(everyDay(days, next))}
        />
      )}
    </div>
  );
}

function DayHours({
  name,
  hours,
  onOpen,
  onChange,
}: {
  name: string;
  hours: readonly Interval[];
  /** A day of its own can be closed. Without this, only the hours can change. */
  onOpen?: (open: boolean) => void;
  onChange: (hours: Interval[]) => void;
}) {
  const t = useMessages().venueSettings;
  const problemId = useId();
  const withBreak = addBreak(hours);
  const wrong = hours.some((part) => !endsAfter(part));
  const options = (times: string[]) => times.map((time) => ({ value: time, label: time }));
  return (
    <div role="group" aria-label={name} className={styles.dayHours}>
      {onOpen && (
        <label className={styles.tick}>
          <input
            type="checkbox"
            data-small-target-ok // The whole label is 44 px.
            checked={hours.length > 0}
            onChange={(event) => onOpen(event.target.checked)}
          />
          {name}
        </label>
      )}
      {hours.length === 0 && <span className={styles.quiet}>{t.closed}</span>}
      <div className={styles.parts}>
        {hours.map((part, index) => {
          const { opens, closes } = choicesFor(hours, index);
          const invalid = !endsAfter(part) && { "aria-invalid": true, "aria-describedby": problemId };
          return (
            <div key={index} className={styles.part}>
              <ListField
                label={format(t.opensAt, { day: name })}
                hideLabel
                options={options(opens)}
                value={part.opensAt}
                {...invalid}
                onChange={(event) => onChange(setTime(hours, index, "opensAt", event.target.value))}
              />
              <span aria-hidden="true">-</span>
              <ListField
                label={format(t.closesAt, { day: name })}
                hideLabel
                options={options(closes)}
                value={part.closesAt}
                {...invalid}
                onChange={(event) => onChange(setTime(hours, index, "closesAt", event.target.value))}
              />
              {index > 0 && (
                <IconButton
                  icon="close"
                  label={format(t.removeBreak, { day: name })}
                  onClick={() => onChange(removeBreak(hours, index))}
                />
              )}
            </div>
          );
        })}
        {withBreak && <Button onClick={() => onChange(withBreak)}>{t.addBreak}</Button>}
      </div>
      <p id={problemId} role="alert" className={`${styles.problem} ${styles.hoursProblem}`}>
        {wrong ? t.hoursWrong : ""}
      </p>
    </div>
  );
}
