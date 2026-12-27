"use client";

import { useEffect, useSyncExternalStore } from "react";

import { browserApi, csrfHeaders } from "./api/browser";
import type { components } from "./api/schema";
import { onLoadAgain } from "./load-again";

export type Me = components["schemas"]["Me"];

/**
 * The signed-in user, loaded once and shared by every screen: Home's greeting and main sport, the
 * Organise sheet's preselected sport. A change made on one screen shows on the others at once.
 * - loading: not known yet;
 * - ready: `me` is the user;
 * - signed-out: the API answered 401;
 * - failed: the API could not be reached.
 */
export type MeState =
  | { status: "loading"; me?: undefined }
  | { status: "ready"; me: Me }
  | { status: "signed-out" | "failed"; me?: undefined };

const LOADING: MeState = { status: "loading" };
let state: MeState = LOADING;
let request: Promise<MeState> | null = null;
const listeners = new Set<() => void>();

function set(next: MeState) {
  state = next;
  for (const listener of listeners) listener();
}

/** Loads the user, once; later calls wait for the same request and get the user as they are now. */
export function loadMe(): Promise<MeState> {
  request ??= browserApi()
    .GET("/api/v1/me")
    .then(({ data, response }): MeState => {
      if (data) return { status: "ready", me: data };
      return { status: response.status === 401 ? "signed-out" : "failed" };
    })
    .catch((): MeState => ({ status: "failed" }))
    .then((next) => {
      set(next);
      return next;
    });
  return request.then(() => state);
}

/** The user, loading it on first use. */
export function useMe(): MeState {
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    // While a page hydrates, it must render as the server did, which never knows the user.
    () => LOADING,
  );
  useEffect(() => {
    void loadMe();
    return onLoadAgain(() => {
      // The first screen to hear it asks; the others find it on its way.
      if (state.status !== "failed") return;
      resetMe();
      void loadMe();
    });
  }, []);
  return current;
}

/**
 * Saves the main sport to the profile ("all" or a sport id). The screens follow at once; if saving fails,
 * they go back to the sport before and this returns false.
 */
export async function setMainSport(mainSport: string): Promise<boolean> {
  if (state.status !== "ready") return false;
  const before = state.me;
  if (before.mainSport === mainSport) return true;
  set({ status: "ready", me: { ...before, mainSport } });
  try {
    const api = browserApi();
    const { data } = await api.PATCH("/api/v1/me", {
      body: { mainSport },
      headers: await csrfHeaders(api),
    });
    if (!data) throw new Error("not saved");
    return true;
  } catch {
    // Go back only if no later choice replaced this one in the meantime.
    if (state.status === "ready" && state.me.mainSport === mainSport) set({ status: "ready", me: before });
    return false;
  }
}

/** Shows a user the API sent back after a change, such as a new name or level on Profile, on every screen. */
export function setMe(me: Me) {
  set({ status: "ready", me });
}

/** The user as they are now, when loaded: for code outside React that changes them. */
export function currentMe(): Me | undefined {
  return state.status === "ready" ? state.me : undefined;
}

/**
 * Forgets the user, as after a reload: in tests, and after signing out or deleting the account. Every
 * screen that shows the user stops showing them at once.
 */
export function resetMe() {
  request = null;
  set(LOADING);
}
