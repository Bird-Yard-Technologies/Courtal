import { browserApi, csrfHeaders } from "@/lib/api/browser";
import type { ApiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

import type { Chat, ChatMessage } from "./messages";

export type ChatMessagesPage = components["schemas"]["ChatMessagesPage"];

/** How many messages one page holds. */
export const PAGE_SIZE = 30;
/** After a long drop, at most this many pages are loaded to catch up; older ones load on scroll up. */
const MAX_CATCH_UP_PAGES = 5;

/** A game's chat, for its header. `null` when it could not be loaded, or you are not in the game. */
export async function loadGameChat(gameId: string, api: ApiClient = browserApi()): Promise<Chat | null> {
  try {
    const { data } = await api.GET("/api/v1/games/{gameId}/chat", { params: { path: { gameId } } });
    return data ?? null;
  } catch {
    return null;
  }
}

/** One page of messages, newest first. `null` when it could not be loaded. */
export async function loadMessages(
  chatId: string,
  cursor?: string,
  api: ApiClient = browserApi(),
): Promise<ChatMessagesPage | null> {
  try {
    const { data } = await api.GET("/api/v1/chats/{chatId}/messages", {
      params: { path: { chatId }, query: { limit: PAGE_SIZE, ...(cursor ? { cursor } : {}) } },
    });
    return data ?? null;
  } catch {
    return null;
  }
}

/**
 * What was sent while the chat was not connected: the newest pages, until one reaches a message the chat
 * already has. `known` holds the ids on screen; when it is empty, only the newest page is loaded.
 * `null` when nothing could be loaded.
 */
export async function loadMissed(
  chatId: string,
  known: ReadonlySet<string>,
  api: ApiClient = browserApi(),
): Promise<ChatMessage[] | null> {
  const found: ChatMessage[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_CATCH_UP_PAGES; page++) {
    const result = await loadMessages(chatId, cursor, api);
    if (!result) return page === 0 ? null : found;
    found.push(...result.items);
    const reachedKnown = known.size === 0 || result.items.some((m) => known.has(m.id));
    if (reachedKnown || !result.nextCursor) break;
    cursor = result.nextCursor;
  }
  return found;
}

export type SendResult = { ok: true; message: ChatMessage } | { ok: false; closed: boolean };

/** Sends a message. `closed` is true when the chat has closed in the meantime (409 chat-closed). */
export async function sendMessage(
  chatId: string,
  text: string,
  api: ApiClient = browserApi(),
): Promise<SendResult> {
  try {
    const { data, error, response } = await api.POST("/api/v1/chats/{chatId}/messages", {
      params: { path: { chatId } },
      body: { text },
      headers: await csrfHeaders(api),
    });
    if (data) return { ok: true, message: data };
    const type = (error as { type?: string } | undefined)?.type ?? "";
    return { ok: false, closed: response.status === 409 && type.endsWith("/chat-closed") };
  } catch {
    return { ok: false, closed: false };
  }
}

/** Marks everything in the chat read. Nothing to do if it fails: the next open marks it again. */
export async function markRead(chatId: string, api: ApiClient = browserApi()): Promise<void> {
  try {
    await api.POST("/api/v1/chats/{chatId}/read", {
      params: { path: { chatId } },
      headers: await csrfHeaders(api),
    });
  } catch {
    // See above.
  }
}

/**
 * Gets a new session from the refresh cookie, after the live connection was refused as `unauthorized`.
 * True when it worked.
 */
export async function refreshSession(api: ApiClient = browserApi()): Promise<boolean> {
  try {
    const { response } = await api.POST("/api/v1/auth/refresh", { headers: await csrfHeaders(api) });
    return response.ok;
  } catch {
    return false;
  }
}
