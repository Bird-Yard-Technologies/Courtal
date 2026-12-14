"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import styles from "./requests.module.css";

export type FilterOption = { id: string; label: string; on: boolean };

export type Filter = {
  id: string;
  /** The menu's heading and name: "Sport", "Days". */
  title: string;
  /** The button's text, what the request has now: "Tennis", "Thu and Sat". */
  label: string;
  options: FilterOption[];
  /** A last row that is not a choice, such as "Choose days and hours". */
  action?: { label: string; run: () => void };
};

export type FilterBarProps = {
  filters: Filter[];
  /** While a change is being saved. */
  disabled?: boolean;
  onPick: (filterId: string, optionId: string) => void;
};

const CHEVRON = (
  <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="m6 9 6 6 6-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const CHECK = (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="m5 12.5 4.5 4.5L19 7.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * The row of dropdowns above the results (screenshot 08-results): one button per filter, which scrolls
 * sideways, and one glass menu under the row for the open one. A menu closes with a pick, Escape, Tab or a
 * tap outside; the arrow keys, Home and End move between its rows.
 */
export function FilterBar({ filters, disabled = false, onPick }: FilterBarProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const triggers = useRef(new Map<string, HTMLButtonElement | null>());
  const items = useRef<Array<HTMLButtonElement | null>>([]);
  const baseId = useId();
  const open = disabled ? undefined : filters.find((filter) => filter.id === openId);
  const rows = open ? open.options.length + (open.action ? 1 : 0) : 0;

  // A tap outside closes the menu.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpenId(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  // Focus the current choice when a menu opens.
  useEffect(() => {
    if (!open) return;
    const index = Math.max(
      0,
      open.options.findIndex((option) => option.on),
    );
    items.current[index]?.focus();
    // Only when it opens: moving with the arrows must not jump back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open?.id]);

  function close(focusTrigger: boolean) {
    if (focusTrigger && openId) triggers.current.get(openId)?.focus();
    setOpenId(null);
  }

  function onMenuKeyDown(event: KeyboardEvent) {
    const index = items.current.findIndex((item) => item === document.activeElement);
    const last = rows - 1;
    const move = (to: number) => {
      event.preventDefault();
      items.current[to]?.focus();
    };
    if (event.key === "ArrowDown") move(index >= last ? 0 : index + 1);
    else if (event.key === "ArrowUp") move(index <= 0 ? last : index - 1);
    else if (event.key === "Home") move(0);
    else if (event.key === "End") move(last);
    else if (event.key === "Escape") {
      event.preventDefault();
      close(true);
    } else if (event.key === "Tab") close(false);
  }

  return (
    <div ref={wrapper} className={styles.filters}>
      <div className={styles.filterBar}>
        {filters.map((filter) => {
          const isOpen = open?.id === filter.id;
          return (
            <button
              key={filter.id}
              ref={(el) => {
                triggers.current.set(filter.id, el);
              }}
              type="button"
              className={styles.filterButton}
              aria-haspopup="menu"
              aria-expanded={isOpen}
              aria-controls={isOpen ? `${baseId}-menu` : undefined}
              disabled={disabled}
              onClick={() => setOpenId(isOpen ? null : filter.id)}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown" && !isOpen) {
                  event.preventDefault();
                  setOpenId(filter.id);
                }
              }}
            >
              <span className={isOpen ? `${styles.filterChip} ${styles.filterChipOpen}` : styles.filterChip}>
                <span className={styles.srOnly}>{filter.title}: </span>
                <span>{filter.label}</span>
                {CHEVRON}
              </span>
            </button>
          );
        })}
      </div>
      {open ? (
        <div
          id={`${baseId}-menu`}
          role="menu"
          aria-labelledby={`${baseId}-title`}
          className={styles.menu}
          onKeyDown={onMenuKeyDown}
        >
          <div id={`${baseId}-title`} className={styles.menuTitle}>
            {open.title}
          </div>
          {open.options.map((option, i) => (
            <button
              key={option.id}
              ref={(el) => {
                items.current[i] = el;
              }}
              type="button"
              role="menuitemradio"
              aria-checked={option.on}
              tabIndex={-1}
              className={option.on ? `${styles.menuItem} ${styles.menuItemOn}` : styles.menuItem}
              onClick={() => {
                const filterId = open.id;
                close(true);
                if (!option.on) onPick(filterId, option.id);
              }}
            >
              <span className={styles.menuLabel}>{option.label}</span>
              {option.on ? CHECK : null}
            </button>
          ))}
          {open.action ? (
            <button
              ref={(el) => {
                items.current[open.options.length] = el;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={`${styles.menuItem} ${styles.menuAction}`}
              onClick={() => {
                const run = open.action?.run;
                close(false);
                run?.();
              }}
            >
              <span className={styles.menuLabel}>{open.action.label}</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
