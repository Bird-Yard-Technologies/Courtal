"use client";

import { useSyncExternalStore } from "react";

/** The moments worth asking about push: right after you created a game, or asked to join one. */
export type PushMoment = "created" | "asked";

/*
 * The question waiting to be asked: which moment, and for which game. It is set when you create a game or
 * ask to join one, and shown inside that game's sheet (PushAsk.tsx). Never on a first visit.
 */
let offer: { moment: PushMoment; gameId: string } | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/** Offers the question for a game you just created or asked to join. */
export function offerPush(moment: PushMoment, gameId: string) {
  offer = { moment, gameId };
  emit();
}

/** Takes the question away: it was answered. */
export function clearPushOffer() {
  if (!offer) return;
  offer = null;
  emit();
}

/** Whether the question is waiting for this moment and game. */
export function usePushOffered(moment: PushMoment, gameId: string | undefined): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => !!offer && offer.moment === moment && offer.gameId === gameId,
    () => false,
  );
}

/** Where the browser remembers "Not now", or that you turned push off here, so the question does not come back by itself. */
const NOT_NOW = "courtal:push-not-now";

export function saidNotNow(): boolean {
  try {
    return window.localStorage.getItem(NOT_NOW) !== null;
  } catch {
    return false;
  }
}

export function rememberNotNow() {
  try {
    window.localStorage.setItem(NOT_NOW, "1");
  } catch {
    // Private browsing may refuse: the question may then come back after the page loads again.
  }
}
