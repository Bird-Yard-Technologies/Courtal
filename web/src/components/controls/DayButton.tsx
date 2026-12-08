import type { ButtonHTMLAttributes } from "react";

import { cx } from "./cx";
import styles from "./day-time.module.css";

export type DayButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "aria-pressed" | "aria-label" | "children"
> & {
  /** The weekday's initial, shown above the circle, such as "T". */
  weekday: string;
  /** The day of the month, in the circle. */
  day: number | string;
  /** The full date for screen readers, such as "Thursday 10 December". */
  label: string;
  pressed: boolean;
};

/**
 * A day in "Days you can play": the weekday's initial above a 42 px circle with the date. Screen readers
 * hear the full date instead, from hidden text, which also keeps the visible text inside the name.
 */
export function DayButton({
  weekday,
  day,
  label,
  pressed,
  type = "button",
  className,
  ...rest
}: DayButtonProps) {
  return (
    <button type={type} aria-pressed={pressed} className={cx(styles.day, className)} {...rest}>
      <span className={styles.date}>{label}</span>
      <span aria-hidden="true">{weekday}</span>
      <span className={styles.circle} aria-hidden="true">
        {day}
      </span>
    </button>
  );
}
