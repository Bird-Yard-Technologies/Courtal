"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { useMessages } from "@/i18n/client";

import styles from "./card-row.module.css";

/**
 * A row of cards that scrolls sideways and snaps to each card. With a mouse there is nothing to swipe, so an
 * arrow shows at each end that has more (COURTAL-321). The children are `CardRowItem`s.
 */
export function CardRow({ label, children }: { label?: string; children: ReactNode }) {
  const t = useMessages().gameCard;
  const list = useRef<HTMLUListElement>(null);
  const [more, setMore] = useState({ before: false, after: false });

  useEffect(() => {
    const row = list.current;
    if (!row) return;
    const measure = () => {
      const before = row.scrollLeft > 8;
      const after = row.scrollLeft + row.clientWidth < row.scrollWidth - 8;
      setMore((was) => (was.before === before && was.after === after ? was : { before, after }));
    };
    measure();
    row.addEventListener("scroll", measure, { passive: true });
    const size = new ResizeObserver(measure);
    size.observe(row);
    return () => {
      row.removeEventListener("scroll", measure);
      size.disconnect();
    };
    // Measured again when the cards change.
  }, [children]);

  function move(direction: 1 | -1) {
    const row = list.current;
    if (!row) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // As far as the cards that are fully in view, so none is skipped.
    const card = (row.firstElementChild as HTMLElement | null)?.offsetWidth ?? row.clientWidth;
    const step = Math.max(1, Math.floor((row.clientWidth - 40) / card)) * (card + 12);
    row.scrollBy({ left: direction * step, behavior: still ? "auto" : "smooth" });
  }

  const arrow = (direction: 1 | -1, text: string) => (
    <button
      type="button"
      className={`${styles.arrow} ${direction === 1 ? styles.next : styles.previous}`}
      aria-label={text}
      onClick={() => move(direction)}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d={direction === 1 ? "M9 5l7 7-7 7" : "M15 5l-7 7 7 7"}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );

  return (
    <div className={styles.wrapper}>
      <ul ref={list} className={styles.row} aria-label={label}>
        {children}
      </ul>
      {more.before ? arrow(-1, t.previousGames) : null}
      {more.after ? arrow(1, t.nextGames) : null}
    </div>
  );
}

/** One card in the row, 304 px wide or as wide as a small screen allows. */
export function CardRowItem({ children }: { children: ReactNode }) {
  return <li className={styles.item}>{children}</li>;
}
