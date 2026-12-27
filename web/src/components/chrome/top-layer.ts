"use client";

import { useSyncExternalStore } from "react";

/*
 * Where floating chrome (the toast and the corner slot) has to be drawn so it stays above open sheets.
 *
 * Sheets are native modal dialogs. A modal dialog sits in the browser's top layer, above everything else on
 * the page, and makes the rest of the page inert. So chrome that must show, and work, above a sheet is
 * drawn inside the top open sheet; with no sheet open it is drawn in the page.
 *
 * Confirm dialogs are not hosts: in the prototype they cover the toast and the corner pill.
 */

const HOST_SELECTOR = "dialog[data-sheet]";

/** Open sheets, the top one last. */
let order: HTMLDialogElement[] = [];
let observer: MutationObserver | null = null;
const listeners = new Set<() => void>();

function isOpenModal(dialog: HTMLDialogElement) {
  if (!dialog.isConnected || !dialog.open) return false;
  try {
    return dialog.matches(":modal");
  } catch {
    // Browsers without :modal: every open sheet is shown with showModal().
    return true;
  }
}

function update() {
  const open = Array.from(document.querySelectorAll<HTMLDialogElement>(HOST_SELECTOR)).filter(isOpenModal);
  // By their place in the stack. One that is closing has none any more, and is still over the others.
  const level = (dialog: HTMLDialogElement) => Number(dialog.dataset.level ?? Infinity);
  const next = open.sort((a, b) => (level(a) === level(b) ? 0 : level(a) - level(b)));
  const changed = next.length !== order.length || next.some((dialog, i) => dialog !== order[i]);
  order = next;
  if (changed) for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!observer) {
    observer = new MutationObserver(update);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["open", "data-level"],
    });
    update();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && observer) {
      observer.disconnect();
      observer = null;
      order = [];
    }
  };
}

function getSnapshot(): HTMLElement | null {
  return order.length ? order[order.length - 1] : document.body;
}

function getServerSnapshot(): HTMLElement | null {
  return null;
}

/** The element to draw floating chrome into: the top open sheet, or the page. Null while prerendering. */
export function useTopLayerHost(): HTMLElement | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
