"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { firstOf, lockedAfter, type Missing } from "./form-steps";

type Refused<P extends string> = Partial<Record<P, { message: string; value: string }>>;
/** What the parts show: which are greyed out, and the red lines. */
type Shown<P extends string> = { locked: readonly P[]; errors: Missing<P> };

export type FormSteps<P extends string> = {
  /** Whether the part is greyed out: a part before it is not complete. */
  locked(part: P): boolean;
  /** The line to show in red on the part, or null. */
  error(part: P): string | null;
  /** The part's `ref`, so the first part with an error can take the focus. */
  ref(part: P): (element: HTMLElement | null) => void;
  /**
   * For the form's button: true when nothing is missing. Otherwise every incomplete part is marked, and
   * the first is scrolled to and focused.
   */
  check(): boolean;
  /** Marks the parts the API refused (a 400 naming fields) with its messages. False when there are none. */
  refuse(errors: Missing<P>): boolean;
};

/**
 * Keeps a part on screen while it grows just after it was scrolled to, as the venue part does when its map
 * arrives. It stops after two seconds, or as soon as the person touches the page. Returns how to stop it.
 */
function follow(element: HTMLElement, show: () => void): () => void {
  if (typeof ResizeObserver === "undefined") return () => {};
  let height = element.offsetHeight;
  const observer = new ResizeObserver(() => {
    if (element.offsetHeight === height) return;
    height = element.offsetHeight;
    show();
  });
  const stop = () => {
    observer.disconnect();
    window.clearTimeout(timer);
    for (const type of INPUTS) window.removeEventListener(type, stop, true);
  };
  const timer = window.setTimeout(stop, 2000);
  for (const type of INPUTS) window.addEventListener(type, stop, { capture: true, passive: true });
  observer.observe(element);
  return stop;
}

const INPUTS = ["pointerdown", "keydown", "wheel", "touchstart"] as const;

/**
 * The state of a form filled in one part at a time (see form-steps.ts).
 *
 * - `order`: the parts, in the form's order.
 * - `missing`: the line to show on each incomplete part. A part that is not in it is complete.
 * - `values`: each part's value as text. A message from the API stays on its part until that value changes.
 * - `active`: whether the form is on screen. The marks are forgotten when it is not.
 *
 * A mark goes when its part is complete, and does not come back until the button is pressed again. Nothing
 * changes while a finger or the mouse is down, so that nothing moves under it.
 */
export function useFormSteps<P extends string>({
  order,
  missing,
  values,
  active,
}: {
  order: readonly P[];
  missing: Missing<P>;
  values: Record<P, string>;
  active: boolean;
}): FormSteps<P> {
  const [marked, setMarked] = useState<readonly P[]>([]);
  const [refused, setRefused] = useState<Refused<P>>({});
  const elements = useRef(new Map<P, HTMLElement>());
  const focusFirst = useRef(false);

  // Marks are dropped as their parts are completed, and all of them when the form leaves the screen.
  const still = active ? marked.filter((part) => missing[part] !== undefined) : [];
  if (still.length !== marked.length) setMarked(still);
  if (!active && Object.keys(refused).length > 0) setRefused({});

  const errors: Missing<P> = {};
  for (const part of still) errors[part] = missing[part];
  for (const part of order) {
    const said = refused[part];
    if (active && said && errors[part] === undefined && said.value === values[part])
      errors[part] = said.message;
  }
  const locked = lockedAfter(order, missing);
  const first = firstOf(order, errors);
  const following = useRef<(() => void) | null>(null);

  // While a finger or the mouse is down, the lines stay as they were: a line that came or went would move
  // what is under the finger, in the middle of a drag across the hours for one.
  const [held, setHeld] = useState<Shown<P> | null>(null);
  const latest = useRef<Shown<P>>({ locked, errors });
  useEffect(() => {
    latest.current = { locked, errors };
  });
  useEffect(() => {
    if (!active) return;
    const hold = () => setHeld(latest.current);
    const release = () => setHeld(null);
    window.addEventListener("pointerdown", hold, true);
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("pointerdown", hold, true);
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("pointercancel", release, true);
      window.removeEventListener("blur", release);
    };
  }, [active]);
  const shown = (active && held) || { locked, errors };

  // After the button was pressed: once the lines are on screen, the first marked part takes the focus.
  useEffect(() => {
    if (!focusFirst.current) return;
    focusFirst.current = false;
    const element = first ? elements.current.get(first) : undefined;
    if (!element) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const show = () => {
      // A tall part, such as an hour grid, shows from its top: its label and its line say what is missing.
      const tall = element.offsetHeight > window.innerHeight / 2;
      element.scrollIntoView({ block: tall ? "start" : "center", behavior: still ? "auto" : "smooth" });
    };
    show();
    element.focus({ preventScroll: true });
    following.current?.();
    following.current = follow(element, show);
  });
  useEffect(() => () => following.current?.(), []);

  const ref = useCallback(
    (part: P) => (element: HTMLElement | null) => {
      if (element) elements.current.set(part, element);
      else elements.current.delete(part);
    },
    [],
  );

  return {
    locked: (part) => shown.locked.includes(part),
    error: (part) => shown.errors[part] ?? null,
    ref,
    check() {
      const parts = order.filter((part) => missing[part] !== undefined);
      if (!parts.length) return true;
      setMarked(parts);
      focusFirst.current = true;
      return false;
    },
    refuse(found) {
      const next: Refused<P> = {};
      for (const part of order) {
        const message = found[part];
        if (message) next[part] = { message, value: values[part] };
      }
      if (!Object.keys(next).length) return false;
      setRefused(next);
      focusFirst.current = true;
      return true;
    },
  };
}
