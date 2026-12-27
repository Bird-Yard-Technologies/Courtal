"use client";

import { useRef, type ReactNode } from "react";

import { RowArrows } from "@/components/controls";
import { useMessages } from "@/i18n/client";

import styles from "./card-row.module.css";

/**
 * A row of cards that scrolls sideways and snaps to each card, with arrows for a mouse. The children are
 * `CardRowItem`s.
 */
export function CardRow({ label, children }: { label?: string; children: ReactNode }) {
  const t = useMessages().gameCard;
  const list = useRef<HTMLUListElement>(null);
  return (
    <div className={styles.wrapper}>
      <ul ref={list} className={styles.row} aria-label={label}>
        {children}
      </ul>
      <RowArrows row={list} previous={t.previousGames} next={t.nextGames} />
    </div>
  );
}

/** One card in the row, 304 px wide or as wide as a small screen allows. */
export function CardRowItem({ children }: { children: ReactNode }) {
  return <li className={styles.item}>{children}</li>;
}
