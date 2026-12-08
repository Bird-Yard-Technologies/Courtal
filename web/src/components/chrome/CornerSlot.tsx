"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";

import styles from "./chrome.module.css";
import { useTopLayerHost } from "./top-layer";

/**
 * The place in the top right corner for the "Something not working?" pill (E10-S8), on every in-app
 * screen. It stays above open sheets and keeps working there (see top-layer.ts). On real phones it sits
 * below the status bar. On desktop, with a side panel open, it moves to the left of the panel.
 */
export function CornerSlot({ children }: { children: ReactNode }) {
  const host = useTopLayerHost();
  if (!host) return null;
  return createPortal(<div className={styles.cornerSlot}>{children}</div>, host);
}

export type BugReportPillProps = {
  /** "Something not working?", in the page's language. */
  label: string;
  onClick: () => void;
};

/** The small glass pill from the prototype's bugBtnSt, 26 px high, with a 44 px tap target. */
export function BugReportPill({ label, onClick }: BugReportPillProps) {
  return (
    <button type="button" className={styles.bugPill} onClick={onClick}>
      <span className={styles.bugPillShape}>
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.2" />
          <path d="M12 7.5v5.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="12" cy="16.5" r="1.4" fill="currentColor" />
        </svg>
        {label}
      </span>
    </button>
  );
}
