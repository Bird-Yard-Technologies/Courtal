"use client";

import { useSyncExternalStore } from "react";

import type { MyStatus } from "./detail";

/*
 * Your place in each game, as the game sheet last saw it. Two uses:
 * - the open game cards on Home and the Games tab show it at once (Pending, You're in, Join), without
 *   loading the list again after you ask, cancel or leave. A list loaded later knows better, so it takes
 *   over again (`listLoaded`);
 * - the games you were waiting for are kept in the browser, so "{organiser} accepted you" shows when the
 *   sheet sees the accept, live or on your next visit, and only once.
 */

const known = new Map<string, { status: MyStatus; at: number }>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Your place in a game as the game sheet last saw it, or `undefined` if it has not seen the game. */
export function knownStatus(gameId: string): MyStatus | undefined {
  return known.get(gameId)?.status;
}

/** `knownStatus`, for a component: it follows every change. */
export function useKnownStatus(gameId: string): MyStatus | undefined {
  return useSyncExternalStore(
    subscribe,
    () => knownStatus(gameId),
    () => undefined,
  );
}

/**
 * A list of open games has arrived, asked for at `askedAt` (from `performance.now()`). What the game sheet
 * saw before that is older than the list, so the cards show the list again. What it saw while the list was
 * on its way stays.
 */
export function listLoaded(askedAt: number) {
  let changed = false;
  for (const [gameId, seen] of known) {
    if (seen.at < askedAt) {
      known.delete(gameId);
      changed = true;
    }
  }
  if (changed) for (const listener of listeners) listener();
}

const WAITING_KEY = "courtal:waiting-games";

function readWaiting(): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(WAITING_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function writeWaiting(ids: string[]) {
  try {
    if (ids.length) window.localStorage.setItem(WAITING_KEY, JSON.stringify(ids));
    else window.localStorage.removeItem(WAITING_KEY);
  } catch {
    // Private mode or storage full: the accept then only shows as "You're in".
  }
}

/**
 * Notes your place in a game. Returns true when the organiser has just accepted you: you were waiting
 * and now you are in.
 */
export function noteStatus(gameId: string, status: MyStatus): boolean {
  const before = known.get(gameId);
  known.set(gameId, { status, at: performance.now() });
  if (!before || before.status !== status) for (const listener of listeners) listener();
  const waiting = readWaiting();
  const wasWaiting = waiting.includes(gameId);
  if (status === "requested") {
    if (!wasWaiting) writeWaiting([...waiting, gameId]);
    return false;
  }
  if (wasWaiting) writeWaiting(waiting.filter((id) => id !== gameId));
  return wasWaiting && status === "accepted";
}

/** For tests: forget everything. */
export function resetKnownStatuses() {
  known.clear();
  writeWaiting([]);
}
