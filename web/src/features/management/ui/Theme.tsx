import type { ReactNode } from "react";

import styles from "./theme.module.css";

/** The venue calendar's colours and shapes, for everything inside. Every management page sits in one. */
export function Theme({ children }: { children: ReactNode }) {
  return <div className={styles.theme}>{children}</div>;
}
