"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { useMyGamesVersion } from "@/features/game/my-games";
import { browserApi, csrfHeaders } from "@/lib/api/browser";
import { currentMe, setMe } from "@/lib/me";
import type { LevelId } from "@/lib/reference";

import { withLevel, type Badge, type HistoryGame, type MyGame, type MySport, type MyStats } from "./profile";

/** At most this many pages of a list; 100 items each. */
const MAX_PAGES = 5;

/*
 * A counter that goes up when the games you joined change here (a request cancelled, a game left), so that
 * list loads again. Nothing else on the page changes then, so nothing else is loaded again.
 */
let joinedVersion = 0;
const listeners = new Set<() => void>();

function useJoinedVersion(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => joinedVersion,
    () => 0,
  );
}

/** Loads the games you joined again. What is on the page stays there until the new list arrives. */
export function reloadJoined() {
  joinedVersion += 1;
  for (const listener of listeners) listener();
}

/**
 * Something loaded from the API once per key: undefined while loading, null when it could not be loaded.
 * A null key loads nothing. A new `version` loads it again and keeps showing what there is meanwhile; if
 * that fails, what there is stays.
 */
function useLoaded<T>(key: string | null, load: () => Promise<T>, version = 0): T | null | undefined {
  const [loaded, setLoaded] = useState<{ key: string; value: T | null }>();
  useEffect(() => {
    if (!key) return;
    let current = true;
    load()
      .then((value) => current && setLoaded({ key, value }))
      .catch(
        () =>
          current &&
          setLoaded((before) =>
            before?.key === key && before.value !== null ? before : { key, value: null },
          ),
      );
    return () => {
      current = false;
    };
    // The key and the version stand for everything the load depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version]);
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
  const joinedVersion = useJoinedVersion();
  // Goes up when a game of yours changes on the organiser sheet: accepted, edited, cancelled.
  const organisedVersion = useMyGamesVersion();
  const api = browserApi();
  const key = (name: string) => (signedIn ? name : null);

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
  const joined = useLoaded(key("joined"), games("joined"), joinedVersion);
  const organised = useLoaded(key("organised"), games("organised"), organisedVersion);

  // Only a game with "Find one later" needs its details, for the days it could be on. Only its organiser
  // can read them, so a game you joined that has no time yet shows no day.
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
  return useLoaded(active ? "stats" : null, async () =>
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

/** Level saves wait for each other: each sends the whole list, so two at once could undo one another. */
let levelSaves: Promise<unknown> = Promise.resolve();

/**
 * Sets your level for a sport, showing it at once. If saving fails, that sport's level goes back to what it
 * was, unless you have changed it again since, and this returns false. Levels set for other sports in the
 * meantime stay.
 */
export async function saveLevel(sportId: string, levelId: LevelId): Promise<boolean> {
  const me = currentMe();
  if (!me) return false;
  const before = me.sports.find((sport) => sport.sportId === sportId);
  setMe({ ...me, sports: withLevel(me.sports, sportId, levelId) });

  const save = levelSaves.then(async () => {
    // The list as it is when this save's turn comes, with every level set while it waited.
    const now = currentMe();
    if (!now) return false;
    const api = browserApi();
    const { data } = await api.PUT("/api/v1/me/sports", {
      body: { sports: now.sports },
      headers: await csrfHeaders(api),
    });
    return !!data;
  });
  levelSaves = save.catch(() => false);
  const saved = await save.catch(() => false);
  if (saved) return true;

  const now = currentMe();
  if (now?.sports.find((sport) => sport.sportId === sportId)?.levelId === levelId) {
    const sports = before
      ? now.sports.map((sport) => (sport.sportId === sportId ? { ...sport, levelId: before.levelId } : sport))
      : now.sports.filter((sport) => sport.sportId !== sportId);
    setMe({ ...now, sports });
  }
  return false;
}

/**
 * What became of cancelling a request or leaving a game:
 * - done: you are out of the game;
 * - gone: there was nothing to cancel or leave any more (the request was answered, or the game was
 *   cancelled or has ended);
 * - accepted: the request you meant to cancel has been accepted, so nothing was done: leaving a game you
 *   are in takes the question first;
 * - failed: it could not be done; try again.
 */
export type LeaveResult = "done" | "gone" | "accepted" | "failed";

/**
 * Cancels your request to join a game (`from` "requested") or leaves a game you are in ("accepted"). The
 * API has one call for both, so before cancelling a request this checks it is still one: a request the
 * organiser accepted a moment ago must not be left without asking.
 */
export async function leaveGame(gameId: string, from: "requested" | "accepted"): Promise<LeaveResult> {
  try {
    const api = browserApi();
    const path = { gameId };
    if (from === "requested") {
      const { data, response } = await api.GET("/api/v1/games/{gameId}/detail", { params: { path } });
      if (!data && response.status !== 404) return "failed";
      if (data?.myStatus !== "requested") {
        reloadJoined();
        return data?.myStatus === "accepted" ? "accepted" : "gone";
      }
    }
    const { response } = await api.DELETE("/api/v1/games/{gameId}/my-spot", {
      params: { path },
      headers: await csrfHeaders(api),
    });
    if (!response.ok && response.status !== 404 && response.status !== 409) return "failed";
    reloadJoined();
    return response.ok ? "done" : "gone";
  } catch {
    return "failed";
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
