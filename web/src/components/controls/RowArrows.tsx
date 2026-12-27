"use client";

import { useEffect, useState, type RefObject } from "react";

import styles from "./row-arrows.module.css";

export type RowArrowsProps = {
  /** The row that scrolls sideways, right before the arrows in an element with `position: relative`. */
  row: RefObject<HTMLElement | null>;
  previous: string;
  next: string;
};

/**
 * With a mouse there is nothing to swipe, so a row that scrolls sideways shows an arrow at each end that has more
 * (COURTAL-321, COURTAL-345). On a touch screen the arrows are not there.
 */
export function RowArrows({ row, previous, next }: RowArrowsProps) {
  const [more, setMore] = useState({ before: false, after: false });

  // After every change of the page around it: the row may have other items.
  useEffect(() => {
    const list = row.current;
    if (!list) return;
    const measure = () => {
      const before = list.scrollLeft > 8;
      const after = list.scrollLeft + list.clientWidth < list.scrollWidth - 8;
      setMore((was) => (was.before === before && was.after === after ? was : { before, after }));
    };
    measure();
    list.addEventListener("scroll", measure, { passive: true });
    const size = new ResizeObserver(measure);
    size.observe(list);
    return () => {
      list.removeEventListener("scroll", measure);
      size.disconnect();
    };
  });

  // A row that opens with something chosen further along starts there, such as the day of the booking you move.
  useEffect(() => {
    const list = row.current;
    const chosen = list?.querySelector('[aria-pressed="true"]');
    if (!list || !chosen) return;
    const view = list.getBoundingClientRect();
    const item = chosen.getBoundingClientRect();
    if (item.left < view.left || item.right > view.right) {
      list.scrollBy({ left: item.left + item.width / 2 - (view.left + view.width / 2) });
    }
  }, [row]);

  function move(direction: 1 | -1) {
    const list = row.current;
    if (!list) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const style = getComputedStyle(list);
    const px = (value: string) => Number.parseFloat(value) || 0;
    const clear = list.clientWidth - px(style.paddingLeft) - px(style.paddingRight);
    const gap = px(style.columnGap);
    const item = (list.firstElementChild as HTMLElement | null)?.offsetWidth ?? clear;
    // As far as the items that are fully in view, so none is skipped.
    const step = Math.max(1, Math.floor((clear + gap) / (item + gap))) * (item + gap);
    list.scrollBy({ left: direction * step, behavior: still ? "auto" : "smooth" });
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
    <>
      {more.before ? arrow(-1, previous) : null}
      {more.after ? arrow(1, next) : null}
    </>
  );
}
