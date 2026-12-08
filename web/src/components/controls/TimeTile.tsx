import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cx } from "./cx";
import styles from "./day-time.module.css";

export type TimeTileProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-pressed" | "children"> & {
  title: ReactNode;
  /** The second line, such as "08-12". */
  detail?: ReactNode;
  pressed: boolean;
};

/**
 * A 64 px time tile, such as "Morning, 08-12". When chosen it turns Fresh with an Abyss ring. The space
 * between the two lines keeps them apart in what screen readers hear (here and in the rows).
 */
export function TimeTile({ title, detail, pressed, type = "button", className, ...rest }: TimeTileProps) {
  return (
    <button type={type} aria-pressed={pressed} className={cx(styles.tile, className)} {...rest}>
      <span className={styles.tileTitle}>{title}</span>{" "}
      {detail && <span className={styles.tileDetail}>{detail}</span>}
    </button>
  );
}
