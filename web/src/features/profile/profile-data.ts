"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { useMyGamesVersion } from "@/features/game/my-games";
import { signOut as endSession } from "@/features/auth/auth-api";
import { browserApi, csrfHeaders } from "@/lib/api/browser";
import { fieldErrors } from "@/lib/form-steps";
import { endPushSignUp, turnPushOff } from "@/features/notifications/push";
import { setMe } from "@/lib/me";

import type { Badge, HistoryGame, MyGame, MySport, MyStats } from "./profile";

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
  // Goes up when a game changes on its sheet: accepted, edited, cancelled, or left by you.
  const gamesVersion = useMyGamesVersion();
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
  const joined = useLoaded(key("joined"), games("joined"), joinedVersion + gamesVersion);
  const organised = useLoaded(key("organised"), games("organised"), gamesVersion);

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

/** Saves your name and shows it everywhere. Refused: it has a phone number, an email address or a link. */
export async function saveName(firstName: string): Promise<"saved" | "refused" | "failed"> {
  try {
    const api = browserApi();
    const { data, error } = await api.PATCH("/api/v1/me", {
      body: { firstName },
      headers: await csrfHeaders(api),
    });
    if (!data) {
      const { name } = fieldErrors(error, (field) => (field === "firstName" ? "name" : null));
      return name ? "refused" : "failed";
    }
    setMe(data);
    return "saved";
  } catch {
    return "failed";
  }
}

/**
 * Changes the list of your sports. The API replaces the whole list, and a position that differs from the
 * saved one counts as chosen by hand, so the change starts from the list as the backend has it now: what is
 * on this page may be older, such as a position a survey answer or another device set (COURTAL-195).
 * Returns false when it was not saved.
 */
export async function changeSports(change: (sports: MySport[]) => MySport[]): Promise<boolean> {
  try {
    const api = browserApi();
    const { data: now } = await api.GET("/api/v1/me");
    if (!now) return false;
    const { data } = await api.PUT("/api/v1/me/sports", {
      body: { sports: change(now.sports) },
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
    // While the session still stands: the backend stops sending this account's push to this browser.
    await turnPushOff();
    return await endSession();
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
    // The backend forgot this browser with the account: end the browser's own push sign-up too.
    if (response.ok) await endPushSignUp();
    return response.ok;
  } catch {
    return false;
  }
}
