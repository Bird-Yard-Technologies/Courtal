"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import styles from "./home.module.css";

export type SportOption = { id: string; label: string; emoji: string };

export type SportMenuProps = {
  /** "all" or a sport id. */
  value: string;
  /** All first, then the sports in the seed's order. */
  options: SportOption[];
  /** The button's text for "all": "All sports". */
  allLabel: string;
  /** The menu's heading, also its name: "Your main sport". */
  title: string;
  onChange: (sportId: string) => void;
};

/**
 * The main sport button next to the greeting and its menu (screenshot 04-sportmenu): All or one sport,
 * with a tick on the current one. A glass menu, as in the prototype. It closes with a pick, Escape, Tab or
 * a tap outside; the arrow keys, Home and End move between the sports.
 */
export function SportMenu({ value, options, allLabel, title, onChange }: SportMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const items = useRef<Array<HTMLButtonElement | null>>([]);
  const menuId = useId();
  const titleId = useId();
  const current = options.find((o) => o.id === value) ?? options[0];

  // A tap outside closes the menu.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  // Focus the current sport when the menu opens.
  useEffect(() => {
    if (!open) return;
    const index = Math.max(
      0,
      options.findIndex((o) => o.id === value),
    );
    items.current[index]?.focus({ preventScroll: true });
    // On a short phone the last sports would be under the tab bar.
    menu.current?.scrollIntoView({ block: "nearest" });
    // Only when it opens: moving with the arrows must not jump back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function close(focusTrigger: boolean) {
    setOpen(false);
    if (focusTrigger) trigger.current?.focus();
  }

  function onMenuKeyDown(event: KeyboardEvent) {
    const index = items.current.findIndex((item) => item === document.activeElement);
    const last = options.length - 1;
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
    <div ref={wrapper} className={styles.sportMenu}>
      <button
        ref={trigger}
        type="button"
        className={styles.sportButton}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((was) => !was)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span className={styles.srOnly}>{title}: </span>
        <span className={styles.sportChip}>
          {current.id !== "all" && current.emoji ? <span aria-hidden="true">{current.emoji}</span> : null}
          <span>{current.id === "all" ? allLabel : current.label}</span>
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="m6 9 6 6 6-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </button>
      {open ? (
        <div
          ref={menu}
          id={menuId}
          role="menu"
          aria-labelledby={titleId}
          className={styles.menu}
          onKeyDown={onMenuKeyDown}
        >
          <div id={titleId} className={styles.menuTitle}>
            {title}
          </div>
          {options.map((option, i) => {
            const on = option.id === value;
            return (
              <button
                key={option.id}
                ref={(el) => {
                  items.current[i] = el;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                tabIndex={-1}
                className={on ? `${styles.menuItem} ${styles.menuItemOn}` : styles.menuItem}
                onClick={() => {
                  onChange(option.id);
                  close(true);
                }}
              >
                <span className={styles.menuEmoji} aria-hidden="true">
                  {option.emoji}
                </span>
                <span className={styles.menuLabel}>{option.label}</span>
                {on ? (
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
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
