"use client";

import { useSyncExternalStore } from "react";

import { bucharestToday } from "./dates";

const noSubscribe = () => () => {};

/** Today in Bucharest ("YYYY-MM-DD"), read in the browser only, so the build never fixes a date. */
export function useToday(): string | null {
  return useSyncExternalStore(
    noSubscribe,
    () => bucharestToday(),
    () => null,
  );
}
