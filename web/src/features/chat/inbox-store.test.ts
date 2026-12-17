import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ChatSummary, Inbox } from "./inbox";
import type { ChatEvent, LiveHandlers } from "./live";
import type { Chat, ChatMessage } from "./messages";

const ME = "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63";
const MARA = "6c1d2e3f-4a5b-4c6d-9e7f-8091a2b3c4d5";

/** What the server has, and every live connection the store opened. */
const server = vi.hoisted(() => ({
  inbox: null as unknown,
  loads: 0,
  organiser: true,
  headerLoads: [] as string[],
  connections: [] as { ids: string[]; handlers: unknown; stopped: boolean }[],
  sheets: [] as string[],
}));

vi.mock("./chat-api", () => ({
  loadChats: vi.fn(async () => {
    server.loads += 1;
    return server.inbox;
  }),
  loadGameChat: vi.fn(async (gameId: string) => {
    server.headerLoads.push(gameId);
    return { organiser: server.organiser } as Chat;
  }),
  refreshSession: vi.fn(async () => true),
}));
vi.mock("./live", async (original) => ({
  ...(await original<typeof import("./live")>()),
  connectChatsLive: vi.fn((ids: readonly string[], handlers: LiveHandlers) => {
    const connection = { ids: [...ids], handlers, stopped: false };
    server.connections.push(connection);
    return () => {
      connection.stopped = true;
    };
  }),
}));
vi.mock("@/lib/me", () => ({ loadMe: vi.fn(async () => ({ status: "ready", me: { id: ME } })) }));
vi.mock("@/lib/api/browser", () => ({ csrfHeaders: vi.fn(async () => ({})) }));
vi.mock("@/components/sheet", () => ({ useSheetStack: () => server.sheets }));

import { chatClosed, chatOpened, FRESH_MS, reloadInbox, resetInbox, useInbox } from "./inbox-store";

const message = (chatId: string, id: string, userId = MARA): ChatMessage => ({
  id,
  chatId,
  kind: "text",
  systemKey: null,
  sender: { userId, firstName: userId === ME ? "Iarina" : "Mara", initial: "M", avatarUrl: null },
  text: `Text ${id}`,
  sentAt: `2026-12-10T15:${id.slice(1).padStart(2, "0")}:00Z`,
});

const chat = (id: string, changes: Partial<ChatSummary> = {}): ChatSummary => ({
  id,
  gameId: `game-${id}`,
  title: "Football 6v6",
  sportId: "football",
  startsAt: "2026-12-12T17:00:00Z",
  lastMessage: message(id, "m0"),
  unread: false,
  readOnly: false,
  ...changes,
});

const has = (...chats: ChatSummary[]) => {
  server.inbox = { chats, unreadCount: chats.filter((c) => c.unread).length } satisfies Inbox;
};

const live = () => server.connections.filter((c) => !c.stopped);
const handlers = () => live()[0].handlers as LiveHandlers;
const push = (event: ChatEvent) => act(() => handlers().onEvent(event));
const settle = () => act(() => vi.advanceTimersByTimeAsync(0));

async function shown() {
  const hook = renderHook(() => useInbox());
  await settle();
  return hook;
}

describe("the inbox store", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T13:00:00Z"));
    resetInbox();
    server.loads = 0;
    server.organiser = true;
    server.headerLoads = [];
    server.connections = [];
    server.sheets = [];
    has(chat("a"), chat("b", { unread: true }));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("loads the chats when a screen shows them, and follows the open ones on one connection", async () => {
    has(chat("b", { unread: true }), chat("a"), chat("old", { readOnly: true }));
    const { result } = await shown();
    expect(result.current).toMatchObject({ status: "ready", unreadCount: 1, myId: ME });
    expect(result.current.chats.map((c) => c.id)).toEqual(["b", "a", "old"]);
    expect(live().map((c) => c.ids)).toEqual([["a", "b"]]);
  });

  it("loads once for two screens that ask together, and stops following when the last one goes", async () => {
    const home = await shown();
    const sheet = await shown();
    expect(server.loads).toBe(1);
    expect(server.connections).toHaveLength(1);
    home.unmount();
    expect(live()).toHaveLength(1);
    sheet.unmount();
    expect(live()).toHaveLength(0);
  });

  it("counts a chat as unread when a message arrives, and moves it to the top", async () => {
    const { result } = await shown();
    push({ type: "message", chatId: "a", message: message("a", "m1") });
    expect(result.current.unreadCount).toBe(2);
    expect(result.current.chats[0]).toMatchObject({ id: "a", unread: true, lastMessage: { id: "m1" } });
  });

  it("does not count your own message", async () => {
    const { result } = await shown();
    push({ type: "message", chatId: "a", message: message("a", "m1", ME) });
    expect(result.current.unreadCount).toBe(1);
    expect(result.current.chats[0]).toMatchObject({ id: "a", unread: false });
  });

  it("clears the dot when the chat opens, and reads what arrives while it is open", async () => {
    const { result } = await shown();
    act(() => chatOpened("game-b"));
    expect(result.current.unreadCount).toBe(0);
    push({ type: "message", chatId: "b", message: message("b", "m1") });
    expect(result.current.unreadCount).toBe(0);
    act(() => chatClosed("game-b"));
    push({ type: "message", chatId: "b", message: message("b", "m2") });
    expect(result.current.unreadCount).toBe(1);
  });

  it("keeps a chat read when a list loaded before the server knew still calls it unread", async () => {
    const { result } = await shown();
    act(() => chatOpened("game-b"));
    act(() => chatClosed("game-b"));
    // The server has not got the read yet: same last message, still unread.
    await act(() => reloadInbox());
    expect(result.current.unreadCount).toBe(0);
    // A newer message nobody read here: unread again.
    has(chat("a"), chat("b", { unread: true, lastMessage: message("b", "m5") }));
    await act(() => reloadInbox());
    expect(result.current.unreadCount).toBe(1);
  });

  it("marks a chat read-only when it closes", async () => {
    const { result } = await shown();
    push({ type: "closed", chatId: "a", message: null });
    expect(result.current.chats.find((c) => c.id === "a")?.readOnly).toBe(true);
  });

  it("loads again when the last sheet closes, and follows a chat that is new", async () => {
    server.sheets = ["organise"];
    const { result, rerender } = await shown();
    expect(server.loads).toBe(1);
    has(chat("c"), chat("a"), chat("b", { unread: true }));
    await act(() => vi.advanceTimersByTimeAsync(FRESH_MS + 1));
    server.sheets = [];
    rerender();
    await settle();
    expect(server.loads).toBe(2);
    expect(result.current.chats.map((c) => c.id)).toEqual(["c", "a", "b"]);
    expect(live().map((c) => c.ids)).toEqual([["a", "b", "c"]]);
    expect(server.connections).toHaveLength(2);
  });

  it("loads again when the page comes back into view and when the connection comes back, but not twice in a moment", async () => {
    await shown();
    await act(async () => handlers().onLive());
    document.dispatchEvent(new Event("visibilitychange"));
    await settle();
    expect(server.loads).toBe(1);
    await act(() => vi.advanceTimersByTimeAsync(FRESH_MS + 1));
    await act(async () => handlers().onLive());
    expect(server.loads).toBe(2);
    await act(() => vi.advanceTimersByTimeAsync(FRESH_MS + 1));
    document.dispatchEvent(new Event("visibilitychange"));
    await settle();
    expect(server.loads).toBe(3);
    // The same chats: the connection is kept.
    expect(server.connections).toHaveLength(1);
  });

  it("starts over without the chat the server refused", async () => {
    const { result } = await shown();
    has(chat("a"));
    await act(async () => handlers().onGone?.());
    await settle();
    expect(result.current.chats.map((c) => c.id)).toEqual(["a"]);
    expect(live().map((c) => c.ids)).toEqual([["a"]]);
  });

  it("waits longer each time the same chats are refused", async () => {
    await shown();
    await act(async () => handlers().onGone?.());
    await settle();
    expect(server.connections).toHaveLength(2);
    await act(async () => handlers().onGone?.());
    await settle();
    expect(server.connections).toHaveLength(2);
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(server.connections).toHaveLength(3);
  });

  it("says failed when nothing could be loaded, tries again, and keeps an older list over a failure", async () => {
    server.inbox = "failed";
    const { result } = await shown();
    expect(result.current.status).toBe("failed");
    has(chat("a"));
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(result.current).toMatchObject({ status: "ready", chats: [{ id: "a" }] });
    server.inbox = "failed";
    await act(() => reloadInbox());
    expect(result.current).toMatchObject({ status: "ready", chats: [{ id: "a" }] });
  });

  it("asks who organises a chat nobody wrote in yet, once", async () => {
    const opened: ChatMessage = {
      ...message("a", "m0"),
      kind: "system",
      systemKey: "chat_opened",
      text: null,
    };
    has(chat("a", { lastMessage: opened }), chat("b"));
    const { result } = await shown();
    expect(server.headerLoads).toEqual(["game-a"]);
    expect(result.current.organiser).toEqual({ a: true });
    await act(() => reloadInbox());
    expect(server.headerLoads).toEqual(["game-a"]);
  });
});
