"use client";

import { useState, useSyncExternalStore } from "react";

/*
 * The open sheets live in the URL, one `sheet` parameter per sheet, the top one last:
 *   /games?sheet=game:42&sheet=player:7
 * So a reload keeps them open, a sheet can be linked to, and the back button closes the top one.
 *
 * Opening a sheet adds a history entry. Closing one from the page (swipe, backdrop, Escape, a button) goes
 * back through that entry when it was added here, so the back button never reopens it. A sheet that came
 * with the page (a link or a reload) has no entry of its own to go back through, so closing it replaces the
 * URL instead of leaving the site.
 */

const PARAM = "sheet";
const CHANGE = "courtal:sheets";
const EMPTY: readonly string[] = [];

/** How many of the current URL's sheets were opened here, each with its own history entry. */
let pushed = 0;
/** The stack's length at the last change, to tell which way the back and forward buttons went. */
let knownLength = 0;
let cache: { search: string; stack: readonly string[] } = { search: "", stack: EMPTY };

function read(): readonly string[] {
  const search = window.location.search;
  if (cache.search !== search) {
    const stack = new URLSearchParams(search).getAll(PARAM);
    cache = { search, stack: stack.length ? stack : EMPTY };
  }
  return cache.stack;
}

if (typeof window !== "undefined") {
  knownLength = read().length;
  window.addEventListener("popstate", () => {
    const length = read().length;
    pushed = Math.max(0, pushed + length - knownLength);
    knownLength = length;
  });
}

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(CHANGE, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(CHANGE, onChange);
  };
}

function urlWith(stack: readonly string[]): string {
  const url = new URL(window.location.href);
  url.searchParams.delete(PARAM);
  const others = url.searchParams.toString();
  // Colons stay readable: ?sheet=game:42 rather than ?sheet=game%3A42.
  const sheets = stack.map((entry) => `${PARAM}=${encodeURIComponent(entry).replaceAll("%3A", ":")}`);
  const search = [others, ...sheets].filter(Boolean).join("&");
  return `${url.pathname}${search ? `?${search}` : ""}${url.hash}`;
}

function changed(stack: readonly string[]) {
  knownLength = stack.length;
  window.dispatchEvent(new Event(CHANGE));
}

/** The open sheets, bottom first. Empty on the server, so sheets open once the page is in the browser. */
export function useSheetStack(): readonly string[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/**
 * Opens a sheet on top of any open ones. `entry` is the sheet's name, optionally followed by a colon and a
 * parameter, such as "game:42".
 */
export function openSheet(entry: string) {
  const next = [...read(), entry];
  window.history.pushState(null, "", urlWith(next));
  pushed += 1;
  changed(next);
}

/*
 * A sheet can have steps, such as the questions of the level survey, each with its own history entry, so the
 * back button goes one step back (COURTAL-319). The step is kept in the entry's state and not in the URL: a
 * reload stays on it, and a link to the sheet opens its start.
 */
type StepState = { courtalStep?: number; courtalDepth?: number };

const stepState = () => (window.history.state ?? {}) as StepState;
/** How many entries the top sheet's steps added. */
const stepDepth = () => stepState().courtalDepth ?? 0;

/** The step the top sheet is on: 0 at its start. */
export function useSheetStep(): number {
  return useSyncExternalStore(
    subscribe,
    () => stepState().courtalStep ?? 0,
    () => 0,
  );
}

/** Goes to a later step of the top sheet. */
export function pushSheetStep(step: number) {
  const state: StepState = { courtalStep: step, courtalDepth: stepDepth() + 1 };
  window.history.pushState(state, "", window.location.href);
  changed(read());
}

/** Goes back through the top sheet's steps: by some, or without a number to its start. */
export function backSheetSteps(by?: number) {
  const back = Math.min(by ?? Infinity, stepDepth());
  if (back > 0) window.history.go(-back);
}

/** Closes the top sheet, uncovering the one below it, if any. */
export function closeSheet() {
  if (!read().length) return;
  const steps = stepDepth();
  if (pushed > 0) {
    window.history.go(-(steps + 1));
    return;
  }
  const close = () => {
    const next = read().slice(0, -1);
    window.history.replaceState(null, "", urlWith(next));
    changed(next);
  };
  if (!steps) {
    close();
    return;
  }
  // After a reload on a step: back to the sheet's own entry first, which came with the page.
  window.addEventListener("popstate", close, { once: true });
  window.history.go(-steps);
}

/** The top sheet's entry as it is now, such as "game:42": for code that must check before it closes one. */
export function topSheet(): string | undefined {
  return read().at(-1);
}

/**
 * Closes every open sheet, then runs `then`: for a row inside a sheet that goes to another page. Going
 * there with the sheets still in the URL's history would leave them open over the new page.
 */
export function closeSheetsThen(then: () => void) {
  const open = read().length;
  const finish = () => {
    // Sheets that came with the page have no history entry to go back through.
    if (read().length) {
      window.history.replaceState(null, "", urlWith([]));
      changed([]);
    }
    then();
  };
  const back = Math.min(pushed, open) + stepDepth();
  if (!back) {
    finish();
    return;
  }
  window.addEventListener("popstate", finish, { once: true });
  window.history.go(-back);
}

/**
 * The parameter of the sheet called `name` in the URL, such as the game's id in "game:42", and whether that
 * sheet is open. The parameter is kept after it closes, so the sheet still shows its content while it
 * slides away.
 */
export function useSheetParam(name: string): { param: string | undefined; open: boolean } {
  const stack = useSheetStack();
  let param: string | undefined;
  for (const entry of stack) {
    const parsed = parseEntry(entry);
    if (parsed.name === name) param = parsed.param;
  }
  const [last, setLast] = useState(param);
  if (param && param !== last) setLast(param);
  return { param: param ?? last, open: param !== undefined };
}

/**
 * Replaces the top sheet with another, as when Create game turns the Organise sheet into the Share sheet.
 * It reuses the top sheet's history entry, so closing the new sheet goes back to the page below.
 */
export function replaceSheet(entry: string) {
  const stack = read();
  if (!stack.length) {
    openSheet(entry);
    return;
  }
  const next = [...stack.slice(0, -1), entry];
  window.history.replaceState(null, "", urlWith(next));
  changed(next);
}

/** Splits "game:42" into its name and parameter. */
export function parseEntry(entry: string): { name: string; param: string | undefined } {
  const colon = entry.indexOf(":");
  return colon === -1
    ? { name: entry, param: undefined }
    : { name: entry.slice(0, colon), param: entry.slice(colon + 1) };
}
