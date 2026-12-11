"use client";

import { useEffect, useRef, type CSSProperties, type MouseEvent } from "react";

import { format } from "@/i18n";
import { useMessages } from "@/i18n/client";

import {
  cellKey,
  cellsBetween,
  decide,
  distanceTo,
  edgeScroll,
  GAP_REACH,
  LONG_PRESS_MS,
  scrollParent,
} from "./drag";
import type { Cell } from "./form";
import styles from "./find.module.css";

export type GridDay = {
  /** "YYYY-MM-DD". */
  date: string;
  /** "Thu", above the date. */
  weekday: string;
  day: number;
  /** "Thursday 10 December", for screen readers. */
  label: string;
};

type Props = {
  days: GridDay[];
  hours: readonly number[];
  /** The hours picked on each day. */
  picked: Record<string, number[]>;
  /**
   * Turns cells on or off. While dragging, `base` is the grid as it was when the drag started: the cells
   * left out of the selection go back to how they were.
   */
  onCells: (cells: Cell[], on: boolean, base?: Record<string, number[]>) => void;
  onWholeDay: (day: string) => void;
};

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * A drag in progress: whether it turns cells on or off, the cell it started on, the last one under the
 * pointer, and the grid before it started.
 */
type Selection = { on: boolean; anchor: Cell; last: Cell; base: Record<string, number[]> };

/** A finger on the grid, before and while its gesture is known. */
type Finger = {
  id: number;
  startX: number;
  startY: number;
  lastY: number;
  lastTime: number;
  velocity: number;
  start: Cell;
  mode: "select" | "scroll" | null;
  timer: number;
};

/**
 * The hour grid of "Per day" (screenshot 06-findperday): a column per picked day and a row per hour. Tap a
 * cell to pick it, or drag across cells to pick (or unpick) them all, like selecting photos on an iPhone:
 * - with a mouse, drag in any direction;
 * - with a finger, drag sideways to start selecting, then in any direction; or hold a cell for a moment
 *   and drag. Dragging up or down from the start scrolls the sheet instead.
 * Near the top or bottom of the sheet the content scrolls while selecting. A tap on a day picks all of it.
 * Each cell is a button, so the keyboard and screen readers pick hours one by one.
 */
/**
 * Up to this many days, a column is at least 44 px wide on the narrowest phone tested (360 px), also at
 * 200% text zoom. With six or seven it is not, and no layout can make it so: those cells stay 44 px tall,
 * and the day above and dragging cover a whole column. Only then do the cells opt out of the 44 px check.
 */
const WIDE_COLUMNS = 5;

export function HourGrid({ days, hours, picked, onCells, onWholeDay }: Props) {
  const t = useMessages().findMatch;
  const narrow = days.length > WIDE_COLUMNS ? "" : undefined;
  const grid = useRef<HTMLDivElement>(null);
  const columns = { "--days": days.length } as CSSProperties;

  // The handlers below are attached once; they read the latest props from here.
  const latest = useRef({ days, hours, picked, onCells });
  useEffect(() => {
    latest.current = { days, hours, picked, onCells };
  });

  const selection = useRef<Selection | null>(null);
  /** A click right after a drag is the end of that drag, not a tap. Each new touch or press resets it. */
  const suppressClickUntil = useRef(0);

  useEffect(() => {
    const root = grid.current;
    if (!root) return;
    let finger: Finger | null = null;
    let pointer: { x: number; y: number } | null = null;
    let frame = 0;
    let inertia = 0;

    const isOn = (cell: Cell) => (latest.current.picked[cell.day] ?? []).includes(cell.hour);
    const toCell = (el: HTMLElement): Cell => ({ day: el.dataset.day!, hour: Number(el.dataset.hour) });
    const cellAt = (x: number, y: number): Cell | null => {
      const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-cell]");
      return el && root.contains(el) ? toCell(el) : null;
    };
    /** The cell a finger starts on: the one under it, or the nearest when it lands between two cells. */
    const cellNear = (x: number, y: number): Cell | null => {
      const under = cellAt(x, y);
      if (under) return under;
      let nearest: HTMLElement | null = null;
      let distance = GAP_REACH;
      for (const el of root.querySelectorAll<HTMLElement>("[data-cell]")) {
        const d = distanceTo(el.getBoundingClientRect(), x, y);
        if (d <= distance) {
          nearest = el;
          distance = d;
        }
      }
      return nearest && toCell(nearest);
    };

    function begin(cell: Cell) {
      const base = latest.current.picked;
      selection.current = { on: !isOn(cell), anchor: cell, last: cell, base };
      latest.current.onCells([cell], selection.current.on, base);
    }
    function extend(x: number, y: number) {
      const s = selection.current;
      const cell = s && cellAt(x, y);
      if (!s || !cell || cellKey(cell) === cellKey(s.last)) return;
      // Everything from the cell it started on to the one under the pointer, as in Photos: moving back
      // makes the selection smaller again.
      const dates = latest.current.days.map((d) => d.date);
      latest.current.onCells(cellsBetween(s.anchor, cell, dates, latest.current.hours), s.on, s.base);
      s.last = cell;
    }

    // While selecting near the top or bottom edge, scroll and keep selecting under the pointer.
    function edgeLoop() {
      frame = 0;
      if (!selection.current || !pointer) return;
      const scroller = scrollParent(root);
      if (!scroller) return;
      const box = scroller.getBoundingClientRect();
      const step = edgeScroll(pointer.y, box.top, box.bottom);
      if (!step) return;
      const before = scroller.scrollTop;
      scroller.scrollTop += step;
      if (scroller.scrollTop === before) return;
      extend(pointer.x, pointer.y);
      frame = requestAnimationFrame(edgeLoop);
    }
    function track(x: number, y: number) {
      pointer = { x, y };
      extend(x, y);
      if (!frame) frame = requestAnimationFrame(edgeLoop);
    }
    function finish() {
      if (selection.current) suppressClickUntil.current = performance.now() + 500;
      selection.current = null;
      pointer = null;
      cancelAnimationFrame(frame);
      frame = 0;
    }

    // A mouse or a pen: pick the first cell once the pointer moves to another, so a plain click stays a
    // click (handled by the cell's onClick).
    let pressed: Cell | null = null;
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "touch" || event.button !== 0) return;
      suppressClickUntil.current = 0;
      pressed = cellAt(event.clientX, event.clientY);
    };
    const onPointerMove = (event: PointerEvent) => {
      // A finger's gesture is handled below, and so is a stylus that also sends touch events.
      if (event.pointerType === "touch" || finger) return;
      // The button came up where this page could not see it (outside the window): the drag is over.
      if ((event.buttons & 1) === 0) {
        pressed = null;
        if (selection.current) finish();
        return;
      }
      if (pressed && !selection.current) {
        const cell = cellAt(event.clientX, event.clientY);
        if (!cell || cellKey(cell) === cellKey(pressed)) return;
        begin(pressed);
      }
      if (selection.current) {
        event.preventDefault();
        track(event.clientX, event.clientY);
      }
    };
    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      pressed = null;
      if (selection.current && !finger) finish();
    };

    // A finger. The grid has `touch-action: none`, so the page never scrolls by itself here: a drag up or
    // down is turned into scrolling by hand, with a little momentum when the finger lets go. A finger that
    // lands in the few px between two cells counts as on the nearest one, so no touch is lost there.
    function stopInertia() {
      cancelAnimationFrame(inertia);
      inertia = 0;
    }
    function glide(scroller: HTMLElement, velocity: number) {
      let v = velocity;
      let last = performance.now();
      const stepFrame = (now: number) => {
        const dt = now - last;
        let moved = true;
        if (dt > 0) {
          last = now;
          const before = scroller.scrollTop;
          scroller.scrollTop -= v * dt;
          moved = scroller.scrollTop !== before;
          v *= Math.pow(0.95, dt / 16);
        }
        // It ends when it is slow enough, and at the top or bottom of the sheet, where nothing moves.
        inertia = moved && Math.abs(v) > 0.02 ? requestAnimationFrame(stepFrame) : 0;
      };
      inertia = requestAnimationFrame(stepFrame);
    }

    const onTouchStart = (event: TouchEvent) => {
      stopInertia();
      // A new gesture: a click from now on belongs to it.
      suppressClickUntil.current = 0;
      if (event.touches.length !== 1) {
        // A second finger ends the gesture: what was picked so far stays, and nothing keeps scrolling.
        if (finger) window.clearTimeout(finger.timer);
        finger = null;
        finish();
        return;
      }
      const touch = event.touches[0];
      const cell = cellNear(touch.clientX, touch.clientY);
      if (!cell) return;
      const now = performance.now();
      finger = {
        id: touch.identifier,
        startX: touch.clientX,
        startY: touch.clientY,
        lastY: touch.clientY,
        lastTime: now,
        velocity: 0,
        start: cell,
        mode: null,
        timer: window.setTimeout(() => {
          if (finger && finger.mode === null) {
            finger.mode = "select";
            begin(finger.start);
          }
        }, LONG_PRESS_MS),
      };
    };
    const onTouchMove = (event: TouchEvent) => {
      if (!finger) return;
      const touch = [...event.touches].find((t) => t.identifier === finger!.id);
      if (!touch) return;
      // The grid owns this gesture: the sheet's swipe to close must not see it.
      event.stopPropagation();
      if (event.cancelable) event.preventDefault();
      if (finger.mode === null) {
        finger.mode = decide(touch.clientX - finger.startX, touch.clientY - finger.startY);
        if (finger.mode) window.clearTimeout(finger.timer);
        if (finger.mode === "select") begin(finger.start);
      }
      if (finger.mode === "select") {
        track(touch.clientX, touch.clientY);
      } else if (finger.mode === "scroll") {
        const scroller = scrollParent(root);
        const now = performance.now();
        const dy = touch.clientY - finger.lastY;
        if (scroller) scroller.scrollTop -= dy;
        finger.velocity = dy / Math.max(1, now - finger.lastTime);
        finger.lastY = touch.clientY;
        finger.lastTime = now;
      }
    };
    const onTouchEnd = (event: TouchEvent) => {
      if (!finger) return;
      if ([...event.touches].some((t) => t.identifier === finger!.id)) return;
      window.clearTimeout(finger.timer);
      const { mode, velocity, lastTime } = finger;
      finger = null;
      if (mode === null) return; // A tap: the cell's click picks it.
      // No click after a drag or a long press.
      if (event.cancelable) event.preventDefault();
      if (mode === "select") finish();
      const scroller = scrollParent(root);
      if (mode === "scroll" && scroller && performance.now() - lastTime < 100) glide(scroller, velocity);
      suppressClickUntil.current = performance.now() + 500;
    };

    root.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerdown", stopInertia, { capture: true });
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    root.addEventListener("touchstart", onTouchStart, { passive: true });
    root.addEventListener("touchmove", onTouchMove, { passive: false });
    root.addEventListener("touchend", onTouchEnd, { passive: false });
    root.addEventListener("touchcancel", onTouchEnd, { passive: false });
    return () => {
      if (finger) window.clearTimeout(finger.timer);
      cancelAnimationFrame(frame);
      stopInertia();
      root.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerdown", stopInertia, { capture: true });
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      root.removeEventListener("touchstart", onTouchStart);
      root.removeEventListener("touchmove", onTouchMove);
      root.removeEventListener("touchend", onTouchEnd);
      root.removeEventListener("touchcancel", onTouchEnd);
    };
  }, []);

  function tap(event: MouseEvent, cell: Cell, on: boolean) {
    // detail 0 is the keyboard or a screen reader, never the end of a drag.
    if (event.detail !== 0 && event.timeStamp < suppressClickUntil.current) return;
    onCells([cell], !on);
  }

  return (
    <div className={styles.grid}>
      <div className={styles.hourColumn} aria-hidden="true">
        {hours.map((h) => (
          <span key={h} className={styles.hourLabel}>
            {pad(h)}
          </span>
        ))}
      </div>
      <div className={styles.gridMain}>
        <div className={styles.columns} style={columns}>
          {days.map((d) => {
            const full = hours.every((h) => (picked[d.date] ?? []).includes(h));
            return (
              <button
                key={d.date}
                type="button"
                className={styles.dayHead}
                data-small-target-ok={narrow}
                aria-pressed={full}
                onClick={() => onWholeDay(d.date)}
              >
                <span className={styles.srOnly}>{format(t.wholeDay, { day: d.label })}</span>
                <span aria-hidden="true" className={styles.dayHeadWeekday}>
                  {d.weekday}
                </span>
                <span aria-hidden="true" className={styles.dayHeadDate}>
                  {d.day}
                </span>
              </button>
            );
          })}
        </div>
        <div
          ref={grid}
          className={`${styles.columns} ${styles.cells}`}
          style={columns}
          role="group"
          aria-label={t.hours}
          onContextMenu={(event) => event.preventDefault()}
        >
          {hours.map((h) =>
            days.map((d) => {
              const on = (picked[d.date] ?? []).includes(h);
              const cell = { day: d.date, hour: h };
              return (
                <button
                  key={`${d.date}|${h}`}
                  type="button"
                  className={styles.cell}
                  data-cell=""
                  data-day={d.date}
                  data-hour={h}
                  data-small-target-ok={narrow}
                  aria-pressed={on}
                  aria-label={format(t.cell, { day: d.label, from: `${pad(h)}:00`, to: `${pad(h + 1)}:00` })}
                  onClick={(event) => tap(event, cell, on)}
                >
                  {on && (
                    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        d="m5 12.5 4.5 4.5L19 7.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </button>
              );
            }),
          )}
        </div>
      </div>
    </div>
  );
}
