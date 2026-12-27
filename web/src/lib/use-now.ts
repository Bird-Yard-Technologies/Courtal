"use client";

import { useSyncExternalStore } from "react";

const MINUTE = 60_000;
let now: Date | null = null;

/** The time, kept to the minute, read in the browser only; `null` on the server. */
export function useNow(): Date | null {
  return useSyncExternalStore(subscribe, read, () => null);
}

function read(): Date {
  const time = Date.now();
  if (!now || Math.floor(now.getTime() / MINUTE) !== Math.floor(time / MINUTE)) now = new Date(time);
  return now;
}

function subscribe(onChange: () => void) {
  const timer = window.setInterval(onChange, 15_000);
  return () => window.clearInterval(timer);
}
