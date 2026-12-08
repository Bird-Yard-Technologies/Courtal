"use client";

import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

/** Shows a CSS variable's current value, read from the page, so the page never repeats tokens.css. */
export function TokenValue({ name }: { name: string }) {
  const value = useSyncExternalStore(
    noSubscribe,
    () => getComputedStyle(document.documentElement).getPropertyValue(name).trim(),
    () => "",
  );
  return <code data-token-value={name}>{value}</code>;
}
