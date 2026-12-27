"use client";

import { useEffect, useSyncExternalStore } from "react";

import { browserApi, csrfHeaders } from "@/lib/api/browser";
import { useLoadVersion } from "@/lib/load-again";
import { currentMe } from "@/lib/me";

import type { MatchRequest, MatchRequestInput } from "./request";

/*
 * Your open Find a match requests, shared by Home's Your requests, the results screen and the Find a match
 * sheet, so a request sent, changed or cancelled in one shows in the others at once. Loaded again each
 * time Home shows, because the number of matches changes while you are away; the list you saw stays on
 * screen meanwhile. `null` when it could not be loaded.
 */
let mine: { userId: string; requests: MatchRequest[] | null } | undefined;
/** The account whose requests are on their way, and which load it is: only the newest one counts. */
let loading: { userId: string; turn: number } | undefined;
let turns = 0;
/** Changes made here while the list was on its way: they are newer than what the list brings. */
let meanwhile: Array<(requests: MatchRequest[]) => MatchRequest[]> = [];
const listeners = new Set<() => void>();

/** No one has more open requests than this in practice; it only stops a loop if paging goes wrong. */
const MAX_PAGES = 5;

function emit() {
  for (const listener of listeners) listener();
}

const withRequest = (request: MatchRequest) => (requests: MatchRequest[]) =>
  requests.some((one) => one.id === request.id)
    ? requests.map((one) => (one.id === request.id ? request : one))
    : // Newest first, as the API lists them.
      [request, ...requests];

const withoutRequest = (id: string) => (requests: MatchRequest[]) => requests.filter((one) => one.id !== id);

function change(apply: (requests: MatchRequest[]) => MatchRequest[]) {
  const userId = currentMe()?.id;
  if (!userId) return;
  if (loading?.userId === userId) meanwhile.push(apply);
  if (mine?.userId === userId && mine.requests) {
    mine = { userId, requests: apply(mine.requests) };
    emit();
  }
}

async function load(userId: string) {
  turns += 1;
  const turn = turns;
  loading = { userId, turn };
  meanwhile = [];
  let requests: MatchRequest[] | null = [];
  try {
    const api = browserApi();
    let cursor: string | undefined;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const { data } = await api.GET("/api/v1/me/match-requests", {
        params: { query: cursor ? { cursor } : {} },
      });
      if (!data) {
        requests = null;
        break;
      }
      requests.push(...data.items);
      if (!data.nextCursor) break;
      cursor = data.nextCursor;
    }
  } catch {
    requests = null;
  }
  if (loading?.turn !== turn) return;
  loading = undefined;
  if (requests) {
    // Only open requests are listed, whatever the server sent.
    requests = meanwhile.reduce(
      (list, apply) => apply(list),
      requests.filter((request) => request.status === "open"),
    );
  } else if (mine?.userId === userId && mine.requests) {
    // A list that was there stays, rather than turning into an error on a bad connection.
    return;
  }
  mine = { userId, requests };
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Your open requests, newest first: undefined while they load the first time, null when they could not be
 * loaded. They are loaded again each time a screen that uses them appears. Loads nothing without an account.
 */
export function useMyRequests(userId: string | undefined): MatchRequest[] | null | undefined {
  const again = useLoadVersion();
  const requests = useSyncExternalStore(
    subscribe,
    () => (userId && mine?.userId === userId ? mine.requests : undefined),
    () => undefined,
  );
  useEffect(() => {
    // Home and the results both use the list: one load serves the two.
    if (userId && loading?.userId !== userId) void load(userId);
  }, [userId, again]);
  return requests;
}

/** Loads your requests again, after they could not be loaded. */
export function reloadMyRequests() {
  const userId = currentMe()?.id;
  if (userId) void load(userId);
}

/** Keeps a request the API just gave: new ones go first, a changed one replaces what was there. */
export function keepRequest(request: MatchRequest) {
  change(request.status === "open" ? withRequest(request) : withoutRequest(request.id));
}

/** Forgets a request that is cancelled or gone. */
export function dropRequest(id: string) {
  change(withoutRequest(id));
}

/** Forgets everything: in tests, and when the account changes. */
export function resetMyRequests() {
  mine = undefined;
  loading = undefined;
  meanwhile = [];
  emit();
}

/** "Cancel request". True when it is cancelled, or was already gone; false when it could not be done. */
export async function cancelRequest(id: string): Promise<boolean> {
  try {
    const api = browserApi();
    const { data, response } = await api.POST("/api/v1/me/match-requests/{requestId}/cancel", {
      params: { path: { requestId: id } },
      headers: await csrfHeaders(api),
    });
    if (!data && response.status !== 404) return false;
    dropRequest(id);
    return true;
  } catch {
    return false;
  }
}

/**
 * Saves a request with a filter changed. Gives the saved request, "gone" when it was cancelled or deleted
 * meanwhile, or null when it could not be saved.
 */
export async function saveRequest(
  id: string,
  body: MatchRequestInput,
): Promise<MatchRequest | "gone" | null> {
  try {
    const api = browserApi();
    const { data, response } = await api.PUT("/api/v1/me/match-requests/{requestId}", {
      params: { path: { requestId: id } },
      body,
      headers: await csrfHeaders(api),
    });
    if (data) {
      keepRequest(data);
      return data;
    }
    if (response.status === 404 || response.status === 409) {
      dropRequest(id);
      return "gone";
    }
    return null;
  } catch {
    return null;
  }
}

/* ---------- Searching ---------- */

/** How long "Finding your match" shows after a request is sent or saved, as in the prototype. */
export const SEARCH_MS = 3200;

/** The request just sent or saved from the Find a match sheet, and until when its results show the search. */
let search: { id: string; until: number } | undefined;
let searchTimer: ReturnType<typeof setTimeout> | undefined;

/** Called by the Find a match sheet when a request is sent or saved, before its results open. */
export function startSearching(id: string) {
  search = { id, until: Date.now() + SEARCH_MS };
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    search = undefined;
    emit();
  }, SEARCH_MS);
  emit();
}

/** Whether this request was sent or saved a moment ago, so its results start with "Finding your match". */
export function useSearching(id: string): boolean {
  return useSyncExternalStore(
    subscribe,
    () => search?.id === id && Date.now() < search.until,
    () => false,
  );
}
