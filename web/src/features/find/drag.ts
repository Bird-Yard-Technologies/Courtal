import type { Cell } from "./form";

/*
 * The geometry behind dragging across the hour grid. The component (HourGrid.tsx) feeds it the cells the
 * pointer passes over; this file has no React, so it is tested on its own.
 */

/** Movement in px before a finger's drag is read as sideways (select) or up and down (scroll). */
export const DECIDE_DISTANCE = 8;
/** Holding a finger still this long on a cell starts selecting, in any direction. */
export const LONG_PRESS_MS = 350;
/** Near the top or bottom edge of the scrolling area, the area scrolls while selecting, in px. */
export const EDGE = 48;
/** The fastest that edge scrolling goes, in px per frame. */
export const EDGE_SPEED = 14;

/** A finger this close to a cell, in px, counts as on it: the 4 px between cells belong to the nearest. */
export const GAP_REACH = 8;

export const cellKey = (cell: Cell) => `${cell.day}|${cell.hour}`;

/** How far a point is from a box, in px: 0 inside it. */
export function distanceTo(
  box: { left: number; top: number; right: number; bottom: number },
  x: number,
  y: number,
): number {
  return Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom));
}

/**
 * Every cell in the rectangle from `a` to `b`, both included. Pointer events come a few px apart, so a fast
 * drag can skip a cell; filling the rectangle between two samples keeps the selection whole, as in Photos.
 */
export function cellsBetween(a: Cell, b: Cell, days: readonly string[], hours: readonly number[]): Cell[] {
  const d0 = days.indexOf(a.day);
  const d1 = days.indexOf(b.day);
  const h0 = hours.indexOf(a.hour);
  const h1 = hours.indexOf(b.hour);
  if (d0 < 0 || d1 < 0 || h0 < 0 || h1 < 0) return [b];
  const cells: Cell[] = [];
  for (let d = Math.min(d0, d1); d <= Math.max(d0, d1); d++) {
    for (let h = Math.min(h0, h1); h <= Math.max(h0, h1); h++) {
      cells.push({ day: days[d], hour: hours[h] });
    }
  }
  return cells;
}

/**
 * How a finger's drag that started on a cell is read, once it has moved far enough: sideways selects, as
 * in the iPhone Photos app; up or down scrolls the sheet. `null` while it is too early to tell.
 */
export function decide(dx: number, dy: number): "select" | "scroll" | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < DECIDE_DISTANCE) return null;
  return Math.abs(dx) > Math.abs(dy) ? "select" : "scroll";
}

/**
 * How far to scroll while selecting with the pointer at `y`, near the edges of the scrolling area from
 * `top` to `bottom`: negative scrolls up, 0 when not near an edge.
 */
export function edgeScroll(y: number, top: number, bottom: number): number {
  if (y < top + EDGE) return -Math.ceil(EDGE_SPEED * Math.min(1, (top + EDGE - y) / EDGE));
  if (y > bottom - EDGE) return Math.ceil(EDGE_SPEED * Math.min(1, (y - (bottom - EDGE)) / EDGE));
  return 0;
}

/** The nearest ancestor that scrolls up and down: the sheet's content. */
export function scrollParent(element: HTMLElement | null): HTMLElement | null {
  for (let el = element?.parentElement ?? null; el; el = el.parentElement) {
    const overflow = getComputedStyle(el).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && el.scrollHeight > el.clientHeight) return el;
  }
  return null;
}
