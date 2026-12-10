"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { browserApi, csrfHeaders } from "@/lib/api/browser";
import { setMe, type Me } from "@/lib/me";
import type { LevelId } from "@/lib/reference";

import { withLevel, type Badge, type HistoryGame, type MyGame, type MySport, type MyStats } from "./profile";

/** At most this many pages of a list; 100 items each. */
const MAX_PAGES = 5;

/*
 * A counter that goes up when your games change here (a request cancelled, a game left), so the lists load
 * again.
 */
let version = 0;
const listeners = new Set<() => void>();

function useVersion(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
    () => 0,
  );
}

/** Loads your games and numbers again. */
export function reloadProfile() {
  version += 1;
  for (const listener of listeners) listener();
}

/**
 * Something loaded from the API once per key: undefined while loading, null when it could not be loaded.
 * A null key loads nothing.
 */
function useLoaded<T>(key: string | null, load: () => Promise<T>): T | null | undefined {
  const [loaded, setLoaded] = useState<{ key: string; value: T | null }>();
  useEffect(() => {
    if (!key) return;
    let current = true;
    load()
      .then((value) => current && setLoaded({ key, value }))
      .catch(() => current && setLoaded({ key, value: null }));
    return () => {
      current = false;
    };
    // The key stands for everything the load depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return key && loaded?.key === key ? loaded.value : undefined;
}

function must<T>(data: T | undefined): T {
  if (data === undefined) throw new Error("not loaded");
  return data;
}

/** Every page of a list that pages with a cursor, up to MAX_PAGES. */
async function allPages<T>(
  page: (cursor: string | undefined) => Promise<{ items: T[]; nextCursor: string | null } | undefined>,
): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < MAX_PAGES; i += 1) {
    const data = must(await page(cursor));
    items.push(...data.items);
    if (!data.nextCursor) break;
    cursor = data.nextCursor;
  }
  return items;
}

export type ProfileData = {
  stats: MyStats | null | undefined;
  badges: Badge[] | null | undefined;
  history: HistoryGame[] | null | undefined;
  joined: MyGame[] | null | undefined;
  organised: MyGame[] | null | undefined;
  /** The days a game you organise with "Find one later" could be on, by game id. */
  candidateDays: Record<string, string[]>;
};

/** What the Profile tab shows, from the backend (COURTAL-53, 69, 88 and 89). Nothing loads while signed out. */
export function useProfileData(signedIn: boolean): ProfileData {
  const v = useVersion();
  const api = browserApi();
  const key = (name: string) => (signedIn ? `${name}:${v}` : null);

  const stats = useLoaded(key("stats"), async () => must((await api.GET("/api/v1/me/stats")).data));
  const badges = useLoaded(key("badges"), async () => must((await api.GET("/api/v1/me/badges")).data).items);
  const history = useLoaded(key("history"), () =>
    allPages(
      async (cursor) =>
        (await api.GET("/api/v1/me/history", { params: { query: { limit: 100, cursor } } })).data,
    ),
  );
  const games = (role: "joined" | "organised") => () =>
    allPages(
      async (cursor) =>
        (await api.GET("/api/v1/me/games", { params: { query: { role, limit: 100, cursor } } })).data,
    );
  const joined = useLoaded(key("joined"), games("joined"));
  const organised = useLoaded(key("organised"), games("organised"));

  // Only a game with "Find one later" needs its details, for the days it could be on.
  const untimed = (organised ?? []).filter((game) => !game.startsAt).map((game) => game.id);
  const days = useLoaded(untimed.length ? `days:${untimed.join(",")}` : null, async () => {
    const found = await Promise.all(
      untimed.map((gameId) =>
        api
          .GET("/api/v1/games/{gameId}", { params: { path: { gameId } } })
          .then(({ data }) => (data ? ([gameId, data.candidateDays ?? []] as const) : null))
          .catch(() => null),
      ),
    );
    return Object.fromEntries(found.filter((entry) => entry !== null));
  });

  return { stats, badges, history, joined, organised, candidateDays: days ?? {} };
}

/** Your numbers alone, for the Add a sport sheet: loaded while `active` is set. */
export function useMyStats(active: boolean): MyStats | null | undefined {
  const v = useVersion();
  return useLoaded(active ? `stats:${v}` : null, async () =>
    must((await browserApi().GET("/api/v1/me/stats")).data),
  );
}

/** Saves your name and shows it everywhere. Returns false when it was not saved. */
export async function saveName(firstName: string): Promise<boolean> {
  try {
    const api = browserApi();
    const { data } = await api.PATCH("/api/v1/me", { body: { firstName }, headers: await csrfHeaders(api) });
    if (!data) return false;
    setMe(data);
    return true;
  } catch {
    return false;
  }
}

/** Saves the whole list of your sports. Returns false when it was not saved. */
export async function saveSports(sports: MySport[]): Promise<boolean> {
  try {
    const api = browserApi();
    const { data } = await api.PUT("/api/v1/me/sports", {
      body: { sports },
      headers: await csrfHeaders(api),
    });
    if (!data) return false;
    setMe(data);
    return true;
  } catch {
    return false;
  }
}

/**
 * Sets your level for a sport, showing it at once. If saving fails, the level goes back and this returns
 * false.
 */
export async function saveLevel(me: Me, sportId: string, levelId: LevelId): Promise<boolean> {
  const sports = withLevel(me.sports, sportId, levelId);
  setMe({ ...me, sports });
  const saved = await saveSports(sports);
  if (!saved) setMe(me);
  return saved;
}

/** Cancels your request to join a game, or leaves it. Returns false when that did not work. */
export async function leaveGame(gameId: string): Promise<boolean> {
  try {
    const api = browserApi();
    const { response } = await api.DELETE("/api/v1/games/{gameId}/my-spot", {
      params: { path: { gameId } },
      headers: await csrfHeaders(api),
    });
    if (!response.ok) return false;
    reloadProfile();
    return true;
  } catch {
    return false;
  }
}

/** Signs you out of this browser. The backend clears the session cookies. */
export async function signOut(): Promise<boolean> {
  try {
    const api = browserApi();
    const { response } = await api.POST("/api/v1/auth/sign-out", { headers: await csrfHeaders(api) });
    return response.ok;
  } catch {
    return false;
  }
}

/** Deletes your account for good, after you confirmed it. The backend signs every session out. */
export async function deleteAccount(): Promise<boolean> {
  try {
    const api = browserApi();
    const { response } = await api.DELETE("/api/v1/me", {
      params: { query: { confirm: true } },
      headers: await csrfHeaders(api),
    });
    return response.ok;
  } catch {
    return false;
  }
}
