import type { ReactNode } from "react";

import { cx } from "./cx";
import styles from "./rows.module.css";

export type RadioOption<T extends string> = {
  value: T;
  label: ReactNode;
  /** Text on the right, such as "3 open". */
  detail?: ReactNode;
  disabled?: boolean;
};

export type RadioGroupProps<T extends string> = {
  /** The question, shown above the group, such as "Pick your spot". */
  legend: ReactNode;
  /** The radio buttons' shared name. */
  name: string;
  options: readonly RadioOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  className?: string;
};

/**
 * One choice from a list of rows, each with a label, a detail and a round radio. These are native radio
 * buttons in a fieldset, so the arrow keys move between them and screen readers hear the question.
 */
export function RadioGroup<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  className,
}: RadioGroupProps<T>) {
  return (
    <fieldset className={cx(styles.fieldset, className)}>
      <legend className={cx(styles.legend, "text-label")}>{legend}</legend>
      <div className={styles.group}>
        {options.map((option) => (
          <label key={option.value} className={cx(styles.row, styles.radioRow)}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
              className={styles.input}
            />
            <span className={styles.label}>{option.label}</span>{" "}
            {option.detail && <span className={styles.detail}>{option.detail}</span>}
            <span className={styles.radio} aria-hidden="true" />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
