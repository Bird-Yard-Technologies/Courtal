import { browserApi, csrfHeaders } from "@/lib/api/browser";
import type { ApiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { refreshSession as refreshTheSession } from "@/lib/session";

import type { Inbox } from "./inbox";
import type { Chat, ChatMessage } from "./messages";

export type ChatMessagesPage = components["schemas"]["ChatMessagesPage"];

/** How many messages one page holds. */
export const PAGE_SIZE = 30;
/** After a long drop, at most this many pages are loaded to catch up; older ones load on scroll up. */
export const MAX_CATCH_UP_PAGES = 5;

/**
 * Why something could not be loaded or sent:
 * - gone: the chat is not yours (any more), or does not exist: you left the game, or were removed (404);
 * - failed: no answer this time; trying again may work.
 */
export type Failure = "gone" | "failed";

/**
 * Gets a new session from the refresh cookie, after the API or the live connection answered that the
 * session has run out. True when it worked. It is the website's one refresh (src/lib/session.ts): calls
 * made at the same time share it, so the live connection and a message being sent do not use the refresh
 * cookie twice.
 */
export async function refreshSession(api?: ApiClient): Promise<boolean> {
  return (await refreshTheSession(api)) === "fresh";
}

/**
 * Makes a call, and once more with a new session when the answer is 401: the session runs out while a chat
 * stays open, and a message must not be lost to that.
 */
async function withSession<R extends { response: Response }>(
  api: ApiClient,
  call: () => Promise<R>,
): Promise<R> {
  const first = await call();
  if (first.response.status !== 401 || !(await refreshSession(api))) return first;
  return call();
}

const failure = (response: Response): Failure => (response.status === 404 ? "gone" : "failed");

/** How many chats the inbox asks for: the most the API gives at once. */
export const INBOX_SIZE = 100;

/** The Chats inbox: my chats, latest activity first, and how many are unread. */
export async function loadChats(api: ApiClient = browserApi()): Promise<Inbox | "failed"> {
  try {
    const { data } = await withSession(api, () =>
      api.GET("/api/v1/chats", { params: { query: { limit: INBOX_SIZE } } }),
    );
    return data ? { chats: data.items, unreadCount: data.unreadCount } : "failed";
  } catch {
    return "failed";
  }
}

/** A game's chat, for its header. `null` when it could not be loaded, or you are not in the game. */
export async function loadGameChat(gameId: string, api: ApiClient = browserApi()): Promise<Chat | null> {
  try {
    const { data } = await withSession(api, () =>
      api.GET("/api/v1/games/{gameId}/chat", { params: { path: { gameId } } }),
    );
    return data ?? null;
  } catch {
    return null;
  }
}

/** One page of messages, newest first, or why it could not be loaded. */
export async function loadMessages(
  chatId: string,
  cursor?: string,
  api: ApiClient = browserApi(),
): Promise<ChatMessagesPage | Failure> {
  try {
    const { data, response } = await withSession(api, () =>
      api.GET("/api/v1/chats/{chatId}/messages", {
        params: { path: { chatId }, query: { limit: PAGE_SIZE, ...(cursor ? { cursor } : {}) } },
      }),
    );
    return data ?? failure(response);
  } catch {
    return "failed";
  }
}

/**
 * What catching up found:
 * - `messages`: the newest messages, newest first;
 * - `joins`: true when they reach a message the chat already has, so they are added to it. False when they
 *   do not (nothing was on screen, or more was missed than is loaded at once): what is on screen then has a
 *   hole before these, so the chat starts over from them;
 * - `olderCursor`: where the messages before these start, for a chat that starts over.
 */
export type Missed = { messages: ChatMessage[]; joins: boolean; olderCursor: string | null };

/**
 * What was sent while the chat was not connected: the newest pages, until one reaches a message the chat
 * already has. `known` holds the ids on screen; when it is empty, only the newest page is loaded.
 */
export async function loadMissed(
  chatId: string,
  known: ReadonlySet<string>,
  api: ApiClient = browserApi(),
): Promise<Missed | Failure> {
  const messages: ChatMessage[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_CATCH_UP_PAGES; page++) {
    const result = await loadMessages(chatId, cursor, api);
    if (result === "gone") return "gone";
    // With nothing new loaded there is nothing to do; with some, the chat starts over from them, and the
    // page that failed is asked for again when you scroll up.
    if (result === "failed") return page === 0 ? "failed" : { messages, joins: false, olderCursor: cursor! };
    messages.push(...result.items);
    if (known.size > 0 && result.items.some((m) => known.has(m.id))) {
      return { messages, joins: true, olderCursor: result.nextCursor };
    }
    // Nothing on screen to reach, or the chat's first message is here and nothing is before it.
    if (known.size === 0 || !result.nextCursor) {
      return { messages, joins: false, olderCursor: result.nextCursor };
    }
    cursor = result.nextCursor;
  }
  return { messages, joins: false, olderCursor: cursor ?? null };
}

export type SendResult = { ok: true; message: ChatMessage } | { ok: false; why: "closed" | Failure };

/**
 * Sends a message. `closed` when the chat has closed in the meantime (409 chat-closed), `gone` when you are
 * not in the game any more.
 */
export async function sendMessage(
  chatId: string,
  text: string,
  /** The same one when a message whose answer never came is sent again (COURTAL-420). */
  requestKey: string,
  api: ApiClient = browserApi(),
): Promise<SendResult> {
  try {
    const { data, error, response } = await withSession(api, async () =>
      api.POST("/api/v1/chats/{chatId}/messages", {
        params: { path: { chatId } },
        body: { text, requestKey },
        headers: await csrfHeaders(api),
      }),
    );
    if (data) return { ok: true, message: data };
    const type = (error as { type?: string } | undefined)?.type ?? "";
    if (response.status === 409 && type.endsWith("/chat-closed")) return { ok: false, why: "closed" };
    return { ok: false, why: failure(response) };
  } catch {
    return { ok: false, why: "failed" };
  }
}

/** Marks everything in the chat read. True when the server has it; if not, the chat marks it again later. */
export async function markRead(chatId: string, api: ApiClient = browserApi()): Promise<boolean> {
  try {
    const { response } = await withSession(api, async () =>
      api.POST("/api/v1/chats/{chatId}/read", {
        params: { path: { chatId } },
        headers: await csrfHeaders(api),
      }),
    );
    return response.ok;
  } catch {
    return false;
  }
}
