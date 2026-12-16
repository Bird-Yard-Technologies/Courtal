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

/** A line of text to type, with its label above. */
export function TextField({ label, ...rest }: ComponentProps<"input"> & { label: ReactNode }) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <input id={id} className={styles.input} {...rest} />
    </div>
  );
}

/** One choice out of many, such as the hour: the browser's own list, so it works everywhere. */
export function ListField({
  label,
  options,
  ...rest
}: Omit<ComponentProps<"select">, "children"> & {
  label: ReactNode;
  options: readonly { value: string; label: string }[];
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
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
  options,
  value,
  onChange,
}: {
  label: string;
  /** Only for screen readers, and as wide as its words: "Zi" and "Săptămână" in the calendar's bar. */
  hideLabel?: boolean;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const id = useId();
  const control = { options, value, onChange };
  if (hideLabel) {
    return <SegmentedControl label={label} className={cx(styles.choice, styles.fit)} {...control} />;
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
