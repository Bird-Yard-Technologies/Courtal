"use client";

import { useSyncExternalStore } from "react";

/*
 * A counter that goes up when a game you organise changes here (someone accepted or removed, the game
 * edited or cancelled) or your place in one does (asked, accepted, confirmed, left), so the lists that show
 * your games load them again: the Games tab and the Profile tab. What is on the page stays there until the
 * new list arrives.
 */
let version = 0;
const listeners = new Set<() => void>();

/** Your games changed: the lists that show them load again. */
export function myGamesChanged() {
  version += 1;
  for (const listener of listeners) listener();
}

export function useMyGamesVersion(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
    () => 0,
  );
}
