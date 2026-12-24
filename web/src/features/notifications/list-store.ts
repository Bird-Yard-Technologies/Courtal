"use client";

import { useEffect, useSyncExternalStore } from "react";

import { useSheetStack } from "@/components/sheet";
import { browserApi, csrfHeaders } from "@/lib/api/browser";

import { withPage, type AppNotification } from "./list";

/**
 * Your notifications as every screen sees them: the bell's badge on Home and the list.
 * - loading: not known yet;
 * - ready: `items` and `unreadCount` are there;
 * - failed: they could not be loaded, and nothing older is there to show.
 */
export type NotificationList = {
  status: "loading" | "ready" | "failed";
  items: readonly AppNotification[];
  nextCursor: string | null;
  unreadCount: number;
};

/** A list this new is not asked for again: several screens ask at the same moment. */
export const FRESH_MS = 3_000;
const PAGE = 20;

const EMPTY: NotificationList = { status: "loading", items: [], nextCursor: null, unreadCount: 0 };

let state = EMPTY;
const listeners = new Set<() => void>();
let loading: Promise<void> | null = null;
let loadedAt = 0;
/** Goes up with every change of account or first page, so an answer from before it is dropped. */
let version = 0;

function set(next: NotificationList) {
  state = next;
  for (const listener of listeners) listener();
}

async function page(cursor?: string) {
  try {
    const { data } = await browserApi().GET("/api/v1/me/notifications", {
      params: { query: { limit: PAGE, cursor } },
    });
    return data ?? null;
  } catch {
    return null;
  }
}

/** Loads the first page again. Calls made while one is under way share it; a failure keeps what is there. */
export function reloadNotifications(): Promise<void> {
  if (loading) return loading;
  const asked = (version += 1);
  loading = page()
    .then((data) => {
      if (asked !== version) return;
      if (data) {
        loadedAt = Date.now();
        set({ status: "ready", ...data });
      } else if (state.status !== "ready") {
        set({ ...state, status: "failed" });
      }
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

/** Loads the first page again unless it was loaded a moment ago. */
export function refreshNotifications(): Promise<void> {
  if (!loading && loadedAt && Date.now() - loadedAt < FRESH_MS) return Promise.resolve();
  return reloadNotifications();
}

/** Adds the next page. False when it could not be loaded. */
export async function moreNotifications(): Promise<boolean> {
  const cursor = state.nextCursor;
  if (!cursor) return true;
  const asked = version;
  const data = await page(cursor);
  if (asked !== version) return true;
  if (!data) return false;
  set({ ...state, items: withPage(state.items, data.items), nextCursor: data.nextCursor });
  return true;
}

/**
 * Marks everything read, as opening the list does. The badge goes at once; the rows keep `read` as it was, so
 * the list still shows what was new until it closes (`listClosed`). When the server did not take it, the
 * count comes back.
 */
export async function markAllRead(): Promise<void> {
  const before = state.unreadCount;
  if (!before) return;
  set({ ...state, unreadCount: 0 });
  try {
    const api = browserApi();
    const { response } = await api.POST("/api/v1/me/notifications/read", {
      body: {},
      headers: await csrfHeaders(api),
    });
    if (response.ok) return;
  } catch {
    // Put the count back below.
  }
  if (state.unreadCount === 0) set({ ...state, unreadCount: before });
}

/** The list closed: what it showed is no longer new the next time, unless marking it read failed. */
export function listClosed() {
  if (state.unreadCount || state.items.every((item) => item.read)) return;
  set({ ...state, items: state.items.map((item) => ({ ...item, read: true })) });
}

const onVisible = () => {
  if (document.visibilityState === "visible") void refreshNotifications();
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    document.addEventListener("visibilitychange", onVisible);
    void refreshNotifications();
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) document.removeEventListener("visibilitychange", onVisible);
  };
}

/**
 * Your notifications, for as long as a screen shows them. They are loaded when the first screen asks, when the
 * page comes back into view, and when the last sheet closes: opening a chat reads its notification.
 */
export function useNotificationList(): NotificationList {
  const current = useSyncExternalStore(
    subscribe,
    () => state,
    // While a page hydrates, it must render as the server did, which never knows them.
    () => EMPTY,
  );
  const sheetOpen = useSheetStack().length > 0;
  useEffect(() => {
    if (!sheetOpen) void refreshNotifications();
  }, [sheetOpen]);
  return current;
}

/** For tests: forget everything. */
export function resetNotificationList() {
  version += 1;
  listeners.clear();
  state = EMPTY;
  loading = null;
  loadedAt = 0;
}

/** For tests: the list as it is now. */
export function notificationList(): NotificationList {
  return state;
}
