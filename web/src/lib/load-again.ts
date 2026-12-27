"use client";

import { useSyncExternalStore } from "react";

/*
 * Loading again what could not be loaded: a tap on "Try again", or the connection coming back (COURTAL-321).
 * Every screen that loads something follows the same counter, so one tap brings back the whole page. What is
 * on the screen stays there until the new answer arrives.
 */
let version = 0;
const listeners = new Set<() => void>();

/** Loads everything on the screen again. */
export function loadAgain() {
  version += 1;
  for (const listener of [...listeners]) listener();
}

/** Calls the listener on every `loadAgain` and when the connection comes back. Returns what stops it. */
export function onLoadAgain(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener("online", loadAgain);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("online", loadAgain);
  };
}

/** Goes up each time everything loads again: an effect that loads something depends on it. */
export function useLoadVersion(): number {
  return useSyncExternalStore(
    onLoadAgain,
    () => version,
    () => 0,
  );
}
