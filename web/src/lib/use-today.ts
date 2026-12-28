"use client";

import { useSyncExternalStore } from "react";

import { bucharestTime, bucharestToday } from "./dates";

const noSubscribe = () => () => {};

/** Today in Bucharest ("YYYY-MM-DD"), read in the browser only, so the build never fixes a date. */
export function useToday(): string | null {
  return useSyncExternalStore(
    noSubscribe,
    () => bucharestToday(),
    () => null,
  );
}

/** The time in Bucharest ("19:05") when the component was last drawn, read in the browser only. */
export function useTimeNow(): string | null {
  return useSyncExternalStore(
    noSubscribe,
    () => bucharestTime(new Date().toISOString()),
    () => null,
  );
}
