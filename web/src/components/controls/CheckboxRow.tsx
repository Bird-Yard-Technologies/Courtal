import type { InputHTMLAttributes, ReactNode } from "react";

import { cx } from "./cx";
import styles from "./rows.module.css";

export type CheckboxRowProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "children"> & {
  label: ReactNode;
  /** Text on the right, such as "2 left". */
  detail?: ReactNode;
};

/** A row with a checkbox, for use inside a RowGroup. The whole row toggles it. */
export function CheckboxRow({ label, detail, className, ...input }: CheckboxRowProps) {
  return (
    <label className={cx(styles.row, className)}>
      <input type="checkbox" className={styles.input} {...input} />
      <span className={styles.box} aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 24 24">
          <path
            d="m5 12.5 4.5 4.5L19 7.5"
            fill="none"
            stroke="var(--color-abyss)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className={styles.label}>{label}</span>{" "}
      {detail && <span className={styles.detail}>{detail}</span>}
    </label>
  );
}

/** The white group that holds checkbox rows, with a hairline between them. */
export function RowGroup({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx(styles.group, className)}>{children}</div>;
}
