"use client";

import { useEffect, useSyncExternalStore } from "react";

import { useSheetStack } from "@/components/sheet";
import { csrfHeaders } from "@/lib/api/browser";
import { loadMe } from "@/lib/me";

import { loadChats, loadGameChat, refreshSession } from "./chat-api";
import { closed, markedRead, received, type ChatSummary, type Inbox } from "./inbox";
import { connectChatsLive, RETRY_DELAYS_MS, type ChatEvent } from "./live";

/**
 * The Chats inbox as every screen sees it: Home's badge and the rows of the Chats sheet.
 * - loading: not known yet;
 * - ready: `chats` and `unreadCount` are current;
 * - failed: they could not be loaded, and nothing older is there to show.
 */
export type InboxState = Inbox & {
  status: "loading" | "ready" | "failed";
  /** Whose messages are yours ("You: ..."). */
  myId: string | undefined;
  /** Whether you organise the game, by chat id, for the chats whose first message is still the last. */
  organiser: Readonly<Record<string, boolean>>;
};

/** A list this new is not asked for again: several screens ask at the same moment. */
export const FRESH_MS = 3_000;

const EMPTY: InboxState = { status: "loading", chats: [], unreadCount: 0, myId: undefined, organiser: {} };

let state = EMPTY;
const listeners = new Set<() => void>();
let loading: Promise<void> | null = null;
let loadedAt = 0;
let failures = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
/** The game whose chat is open: what arrives in it is read at once. */
let reading: string | undefined;
/**
 * The last message of each chat you had open here, by game id. The chat sheet tells the server it was read,
 * and a list loaded before the server knows would bring the green dot back: a chat whose last message is
 * still this one stays read.
 */
const readUpTo = new Map<string, string>();
/** The chats asked about their organiser, so each is asked once. */
const asked = new Set<string>();
let stopLive: (() => void) | null = null;
/** The chats the live connection is subscribed to. */
let liveKey = "";
/** The chats of the connection the server last refused, and how many times in a row. */
let refusedKey = "";
let refusals = 0;
let refusedTimer: ReturnType<typeof setTimeout> | undefined;

function set(next: InboxState) {
  state = next;
  for (const listener of listeners) listener();
}

const active = () => listeners.size > 0;

const isRead = (chat: ChatSummary) =>
  chat.gameId === reading || (!!chat.lastMessage && readUpTo.get(chat.gameId) === chat.lastMessage.id);

/** Loads the chats again, whatever is there. Calls made while one is under way share it. */
export function reloadInbox(): Promise<void> {
  loading ??= Promise.all([loadMe(), loadChats()])
    .then(([me, inbox]) => {
      clearTimeout(retryTimer);
      if (inbox === "failed") {
        // What is on screen stays; with nothing there, the sheet says so.
        if (state.status !== "ready") set({ ...state, status: "failed" });
        if (active()) {
          const delay = RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length - 1)];
          failures += 1;
          retryTimer = setTimeout(() => void reloadInbox(), delay);
        }
        return;
      }
      failures = 0;
      loadedAt = Date.now();
      set({ ...state, ...markedRead(inbox, isRead), status: "ready", myId: me.me?.id });
      learnOrganisers();
      follow();
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

/** Loads the chats again unless they were loaded a moment ago. */
export function refreshInbox(): Promise<void> {
  if (!loading && loadedAt && Date.now() - loadedAt < FRESH_MS) return Promise.resolve();
  return reloadInbox();
}

/**
 * A chat that nobody wrote in yet shows its first message, which reads differently for the organiser. The
 * inbox does not say who organises, so the chat's own header is asked, once.
 */
function learnOrganisers() {
  for (const chat of state.chats) {
    if (chat.lastMessage?.systemKey !== "chat_opened" || asked.has(chat.id)) continue;
    asked.add(chat.id);
    void loadGameChat(chat.gameId).then((full) => {
      if (full) set({ ...state, organiser: { ...state.organiser, [chat.id]: full.organiser } });
      else asked.delete(chat.id);
    });
  }
}

function stopFollowing() {
  stopLive?.();
  stopLive = null;
  liveKey = "";
}

/** Keeps one live connection for the chats that are still open; a closed chat gets nothing new. */
function follow() {
  if (!active()) return;
  const ids = state.chats
    .filter((chat) => !chat.readOnly)
    .map((chat) => chat.id)
    .sort();
  const key = ids.join(",");
  if (key === liveKey) return;
  stopFollowing();
  liveKey = key;
  if (!ids.length) return;
  stopLive = connectChatsLive(
    ids,
    { onEvent, onLive: () => void refreshInbox(), onGone },
    { connectHeaders: () => csrfHeaders(), refreshSession: () => refreshSession() },
  );
}

function onEvent(event: ChatEvent) {
  if (event.type === "closed") {
    set({ ...state, ...closed(state, event.chatId) });
    return;
  }
  const message = event.message;
  const chat = state.chats.find((c) => c.id === event.chatId);
  if (!message || !chat) return;
  const open = chat.gameId === reading;
  if (open) readUpTo.set(chat.gameId, message.id);
  set({ ...state, ...received(state, message, state.myId, open) });
}

/**
 * The server refused one of the chats (you left its game, or were removed) and closed the connection,
 * without saying which. The list is loaded again, which leaves that chat out, and the connection starts
 * over. If the same chats are refused again, each try waits longer.
 */
function onGone() {
  const key = liveKey;
  stopFollowing();
  refusals = key === refusedKey ? refusals + 1 : 0;
  refusedKey = key;
  clearTimeout(refusedTimer);
  refusedTimer = setTimeout(
    () => void reloadInbox(),
    refusals === 0 ? 0 : RETRY_DELAYS_MS[Math.min(refusals, RETRY_DELAYS_MS.length - 1)],
  );
}

const onVisible = () => {
  if (document.visibilityState === "visible") void refreshInbox();
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    document.addEventListener("visibilitychange", onVisible);
    void refreshInbox().then(follow);
  }
  return () => {
    listeners.delete(listener);
    if (active()) return;
    document.removeEventListener("visibilitychange", onVisible);
    clearTimeout(retryTimer);
    clearTimeout(refusedTimer);
    stopFollowing();
  };
}

/**
 * The chat sheet opened a game's chat: its green dot goes, and what arrives while it is open is read. The
 * chat sheet itself tells the server (ChatSheet.tsx).
 */
export function chatOpened(gameId: string) {
  reading = gameId;
  const chat = state.chats.find((c) => c.gameId === gameId);
  if (chat?.lastMessage) readUpTo.set(gameId, chat.lastMessage.id);
  const next = markedRead(state, isRead);
  if (next !== state) set({ ...state, ...next });
}

export function chatClosed(gameId: string) {
  if (reading === gameId) reading = undefined;
}

/**
 * The Chats inbox, kept current for as long as a screen shows it: Home, for the badge on the chat button,
 * and the Chats sheet. It is loaded when the first screen asks, when the page comes back into view, when
 * the live connection comes back after a drop, and when the last sheet closes, because joining or
 * organising a game adds a chat. Messages that arrive in between come over the live connection.
 */
export function useInbox(): InboxState {
  const current = useSyncExternalStore(
    subscribe,
    () => state,
    // While a page hydrates, it must render as the server did, which never knows the chats.
    () => EMPTY,
  );
  const sheetOpen = useSheetStack().length > 0;
  useEffect(() => {
    if (!sheetOpen) void refreshInbox();
  }, [sheetOpen]);
  return current;
}

/** For tests: forget everything. */
export function resetInbox() {
  clearTimeout(retryTimer);
  clearTimeout(refusedTimer);
  stopFollowing();
  listeners.clear();
  state = EMPTY;
  loading = null;
  loadedAt = 0;
  failures = 0;
  reading = undefined;
  readUpTo.clear();
  asked.clear();
  refusedKey = "";
  refusals = 0;
}
