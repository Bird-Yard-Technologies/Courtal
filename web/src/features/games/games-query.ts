"use client";

import { useSyncExternalStore } from "react";

/*
 * The Games tab's choices live in the URL, so a reload keeps them: /games?view=list&sport=tennis&day=2026-12-12.
 * Changing one replaces the URL rather than adding a history entry, so the back button leaves the tab.
 * The open sheets' `sheet` parameters are kept as they are.
 */

export type GamesView = "calendar" | "list";

export type GamesQuery = {
  /** Calendar unless the URL says list. */
  view: GamesView;
  /** "all" or a sport id; null when the URL has none, so the main sport applies. */
  sport: string | null;
  /** The chosen day, "YYYY-MM-DD"; null when the URL has none. */
  day: string | null;
};

const CHANGE = "courtal:games-query";
const DEFAULT: GamesQuery = { view: "calendar", sport: null, day: null };
let cache: { search: string; query: GamesQuery } = { search: "", query: DEFAULT };

/** Reads the choices from a query string. */
export function parseGamesQuery(search: string): GamesQuery {
  const params = new URLSearchParams(search);
  const day = params.get("day");
  return {
    view: params.get("view") === "list" ? "list" : "calendar",
    sport: params.get("sport") || null,
    day: day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null,
  };
}

function read(): GamesQuery {
  const search = window.location.search;
  if (cache.search !== search) cache = { search, query: parseGamesQuery(search) };
  return cache.query;
}

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(CHANGE, onChange);
  window.addEventListener("courtal:sheets", onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(CHANGE, onChange);
    window.removeEventListener("courtal:sheets", onChange);
  };
}

/** The tab's choices. The defaults on the server and while the page hydrates. */
export function useGamesQuery(): GamesQuery {
  return useSyncExternalStore(subscribe, read, () => DEFAULT);
}

/** Changes some of the choices. Calendar, which is the default, leaves `view` out of the URL. */
export function setGamesQuery(changes: Partial<GamesQuery>) {
  const url = new URL(window.location.href);
  const next = { ...read(), ...changes };
  const set = (key: string, value: string | null) =>
    value ? url.searchParams.set(key, value) : url.searchParams.delete(key);
  set("view", next.view === "list" ? "list" : null);
  set("sport", next.sport);
  set("day", next.day);
  // Keep the sheets last, as the sheet stack writes them.
  const sheets = url.searchParams.getAll("sheet");
  url.searchParams.delete("sheet");
  const others = url.searchParams.toString();
  const search = [
    others,
    ...sheets.map((entry) => `sheet=${encodeURIComponent(entry).replaceAll("%3A", ":")}`),
  ]
    .filter(Boolean)
    .join("&");
  window.history.replaceState(
    window.history.state,
    "",
    `${url.pathname}${search ? `?${search}` : ""}${url.hash}`,
  );
  window.dispatchEvent(new Event(CHANGE));
}
