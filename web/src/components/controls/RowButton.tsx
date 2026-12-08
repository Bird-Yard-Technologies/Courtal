import type { ButtonHTMLAttributes } from "react";

import { cx } from "./cx";
import styles from "./row-button.module.css";

export type RowButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-pressed"> & {
  /** green: Accept. quiet: Decline, Remove, and Paid before it is pressed. */
  tone?: "green" | "quiet";
  /** For toggles such as Paid: Abyss with green text when pressed. */
  pressed?: boolean;
};

/** A small button inside a list row. The tap target is 44 px even though the shape is 36 px. */
export function RowButton({
  tone = "quiet",
  pressed,
  type = "button",
  className,
  children,
  ...rest
}: RowButtonProps) {
  return (
    <button
      type={type}
      aria-pressed={pressed}
      className={cx(styles.target, tone === "green" && styles.green, className)}
      {...rest}
    >
      <span className={styles.shape}>{children}</span>
    </button>
  );
}
