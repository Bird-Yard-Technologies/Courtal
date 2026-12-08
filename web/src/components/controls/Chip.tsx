import type { ButtonHTMLAttributes } from "react";

import styles from "./chip.module.css";
import { cx } from "./cx";

export type ChipProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-pressed"> & {
  /** Whether the chip is selected. Screen readers announce it as pressed. */
  pressed: boolean;
  /** light: on paper and in sheets. dark: on dark game cards. */
  tone?: "light" | "dark";
};

/** A toggle chip. The tap target is 44 px even though the shape is 38 px. */
export function Chip({ pressed, tone = "light", type = "button", className, children, ...rest }: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={pressed}
      className={cx(styles.target, styles[tone], className)}
      {...rest}
    >
      <span className={styles.shape}>{children}</span>
    </button>
  );
}
