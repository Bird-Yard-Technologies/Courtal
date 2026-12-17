"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/**
 * What the side panel and the small card share. Both leave the calendar usable next to them, so they are
 * not modal dialogs:
 * - Escape and a click anywhere outside close them. The click still does what it was for, so clicking
 *   another booking closes one card and opens the next;
 * - focus moves in when they open, unless a field inside took it, and back to what opened them when they
 *   close, unless the person has moved on to something else.
 *
 * @param openedBy what opened it, when that is known. Otherwise it is what has the focus as it opens, which
 *   Safari does not give to a clicked button.
 */
export function useDismiss(
  element: RefObject<HTMLElement | null>,
  onClose: () => void,
  openedBy?: HTMLElement,
) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  // Read while rendering for the first time: a field inside with autoFocus takes the focus right after.
  const [opener] = useState(
    () => openedBy ?? (typeof document === "undefined" ? null : document.activeElement),
  );

  useEffect(() => {
    const el = element.current;
    if (el && !el.contains(document.activeElement)) el.focus();

    function onClick(event: MouseEvent) {
      if (el && event.target instanceof Node && !el.contains(event.target)) close.current();
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // In a question on top, such as "Cancel this booking?", Escape only answers the question.
      if (event.target instanceof Element && event.target.closest("dialog[open]")) return;
      close.current();
    }
    // Before the page's own handlers run, while what was clicked is still there.
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKeyDown);
      const lost = !document.activeElement || document.activeElement === document.body;
      if (lost && opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [element, opener]);
}
