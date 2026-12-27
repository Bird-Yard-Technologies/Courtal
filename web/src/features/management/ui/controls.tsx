"use client";

import { useId, type ComponentProps, type ReactNode } from "react";

import { SegmentedControl, type SegmentedOption } from "@/components/controls";

import styles from "./controls.module.css";
import { Icon, type IconName } from "./Icon";

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");

export type ButtonProps = ComponentProps<"button"> & {
  /** primary: the green button, one per screen. plain: white. danger: white with red text. */
  variant?: "primary" | "plain" | "danger";
  /** medium: 44 px. large: 50 px, a panel's main button. */
  size?: "medium" | "large";
  icon?: IconName;
  fullWidth?: boolean;
};

export function Button({
  variant = "plain",
  size = "medium",
  icon,
  fullWidth,
  type = "button",
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        styles.button,
        variant !== "plain" && styles[variant],
        size === "large" && styles.large,
        fullWidth && styles.fullWidth,
        className,
      )}
      {...rest}
    >
      {icon && <Icon name={icon} size={18} weight={variant === "primary" ? 2.5 : 2} />}
      {children}
    </button>
  );
}

/** A button that is only an icon. `label` is what screen readers say. */
export function IconButton({
  icon,
  label,
  className,
  ...rest
}: Omit<ComponentProps<"button">, "children"> & { icon: IconName; label: string }) {
  return (
    <button type="button" aria-label={label} className={cx(styles.iconButton, className)} {...rest}>
      <Icon name={icon} size={22} />
    </button>
  );
}

/** A line of text to type, with its label above, and what is wrong with it below, in red. */
export function TextField({
  label,
  error,
  ...rest
}: ComponentProps<"input"> & { label: ReactNode; error?: string }) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <input
        id={id}
        className={styles.input}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        {...rest}
      />
      {error && (
        <span id={`${id}-error`} className={styles.error}>
          {error}
        </span>
      )}
    </div>
  );
}

/** One choice out of many, such as the hour: the browser's own list, so it works everywhere. */
export function ListField({
  label,
  hideLabel,
  options,
  ...rest
}: Omit<ComponentProps<"select">, "children"> & {
  label: ReactNode;
  /** Only for screen readers, as the court in the week's bar. */
  hideLabel?: boolean;
  options: readonly { value: string; label: string }[];
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={hideLabel ? styles.hidden : styles.label}>
        {label}
      </label>
      <div className={styles.select}>
        <select id={id} className={styles.input} {...rest}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <Icon name="down" size={18} />
      </div>
    </div>
  );
}

/** One choice out of a few, such as the court or the length. */
export function ChoiceRow<T extends string>({
  label,
  hideLabel,
  fit = true,
  options,
  value,
  onChange,
}: {
  label: string;
  /** Only for screen readers. Then it is as wide as its words, as "Zi" and "Săptămână" in the calendar's bar, unless `fit` is false. */
  hideLabel?: boolean;
  fit?: boolean;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const id = useId();
  const control = { options, value, onChange };
  if (hideLabel) {
    return <SegmentedControl label={label} className={cx(styles.choice, fit && styles.fit)} {...control} />;
  }
  return (
    <div className={styles.field}>
      <span id={id} className={styles.label}>
        {label}
      </span>
      <SegmentedControl labelledBy={id} className={styles.choice} {...control} />
    </div>
  );
}

/** One thing to turn on or off, such as "Se repetă săptămânal". */
export function TickBox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={styles.tickBox}>
      <input
        type="checkbox"
        data-small-target-ok // The whole label is 44 px.
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

/** A longer text to type, with what it is for under its label. */
export function TextArea({
  label,
  description,
  ...rest
}: ComponentProps<"textarea"> & { label: ReactNode; description: ReactNode }) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <span id={`${id}-description`} className={styles.description}>
        {description}
      </span>
      <textarea
        id={id}
        className={cx(styles.input, styles.area)}
        aria-describedby={`${id}-description`}
        {...rest}
      />
    </div>
  );
}
