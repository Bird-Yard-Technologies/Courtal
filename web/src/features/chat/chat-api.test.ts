import { afterEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "@/lib/api/client";
import { forgetSession } from "@/lib/session";

import {
  INBOX_SIZE,
  loadChats,
  loadMessages,
  loadMissed,
  markRead,
  MAX_CATCH_UP_PAGES,
  refreshSession,
  sendMessage,
} from "./chat-api";

const CHAT = "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e";
const KEY = "8d1f2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b";

const message = (id: string) => ({
  id,
  chatId: CHAT,
  kind: "text",
  systemKey: null,
  sender: { userId: "u", firstName: "Mara", initial: "M" },
  text: id,
  sentAt: "2026-12-10T15:00:00Z",
});

/** Pages of messages, newest first, two per page: m6 m5 | m4 m3 | m2 m1. */
function pagedApi() {
  const pages: Record<string, { items: unknown[]; nextCursor: string | null }> = {
    first: { items: [message("m6"), message("m5")], nextCursor: "p2" },
    p2: { items: [message("m4"), message("m3")], nextCursor: "p3" },
    p3: { items: [message("m2"), message("m1")], nextCursor: null },
  };
  const fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    return Response.json(pages[url.searchParams.get("cursor") ?? "first"]);
  });
  return { api: createApiClient("http://api.test", fetch), fetch };
}

const ids = (missed: Awaited<ReturnType<typeof loadMissed>>) =>
  typeof missed === "string" ? missed : missed.messages.map((m) => m.id);

describe("loadMissed", () => {
  it("loads pages until it reaches a message already on screen", async () => {
    const { api, fetch } = pagedApi();
    const missed = await loadMissed(CHAT, new Set(["m3", "m2"]), api);
    expect(ids(missed)).toEqual(["m6", "m5", "m4", "m3"]);
    expect(missed).toMatchObject({ joins: true });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("loads only the newest page when nothing is on screen yet, and says where the older ones start", async () => {
    const { api, fetch } = pagedApi();
    const missed = await loadMissed(CHAT, new Set(), api);
    expect(ids(missed)).toEqual(["m6", "m5"]);
    expect(missed).toMatchObject({ joins: false, olderCursor: "p2" });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("stops at the oldest page: the whole chat, with nothing before it", async () => {
    const { api, fetch } = pagedApi();
    const missed = await loadMissed(CHAT, new Set(["gone"]), api);
    expect(ids(missed)).toHaveLength(6);
    expect(missed).toMatchObject({ joins: false, olderCursor: null });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("starts over when more was missed than it loads at once, so no hole is left", async () => {
    // Endless pages of two, none of them on screen.
    let n = 1000;
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      const page = Number(url.searchParams.get("cursor") ?? 0);
      return Response.json({ items: [message(`m${n--}`), message(`m${n--}`)], nextCursor: String(page + 1) });
    });
    const missed = await loadMissed(CHAT, new Set(["old"]), createApiClient("http://api.test", fetch));
    expect(fetch).toHaveBeenCalledTimes(MAX_CATCH_UP_PAGES);
    expect(ids(missed)).toHaveLength(MAX_CATCH_UP_PAGES * 2);
    // The messages before these load from here as you scroll up.
    expect(missed).toMatchObject({ joins: false, olderCursor: String(MAX_CATCH_UP_PAGES) });
  });

  it("starts over from what it has when a later page fails, and asks for that page again on scroll", async () => {
    const { fetch } = pagedApi();
    let calls = 0;
    const flaky = createApiClient("http://api.test", async (input) => {
      calls += 1;
      return calls === 2 ? Response.json({ status: 500 }, { status: 500 }) : fetch(input);
    });
    const missed = await loadMissed(CHAT, new Set(["m1"]), flaky);
    expect(ids(missed)).toEqual(["m6", "m5"]);
    expect(missed).toMatchObject({ joins: false, olderCursor: "p2" });
  });

  it("says failed when the API cannot be reached, and gone when the chat is not yours", async () => {
    const offline = createApiClient("http://api.test", async () => {
      throw new TypeError("offline");
    });
    expect(await loadMissed(CHAT, new Set(["m1"]), offline)).toBe("failed");
    const notFound = createApiClient("http://api.test", async () =>
      Response.json({ type: "https://courtal.app/problems/chat-not-found", status: 404 }, { status: 404 }),
    );
    expect(await loadMissed(CHAT, new Set(["m1"]), notFound)).toBe("gone");
    expect(await loadMessages(CHAT, undefined, notFound)).toBe("gone");
  });
});

describe("a session that ran out", () => {
  // A refresh that works marks the browser as signed in; each test starts without that.
  afterEach(forgetSession);

  /** Answers 401 until the session is refreshed. */
  function expiring() {
    let fresh = false;
    const calls: string[] = [];
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const request = input as Request;
      const path = new URL(request.url).pathname;
      calls.push(`${request.method} ${path}`);
      if (path.endsWith("/auth/csrf")) return new Response(null, { status: 204 });
      if (path.endsWith("/auth/refresh")) {
        await new Promise((resolve) => setTimeout(resolve, 40));
        fresh = true;
        return new Response(null, { status: 204 });
      }
      if (!fresh) return Response.json({ status: 401 }, { status: 401 });
      if (request.method === "POST" && path.endsWith("/messages")) {
        return Response.json(message("new"), { status: 201 });
      }
      if (request.method === "POST") return new Response(null, { status: 204 });
      return Response.json({ items: [message("m1")], nextCursor: null });
    });
    return { api: createApiClient("http://api.test", fetch), calls };
  }
  const refreshes = (calls: string[]) => calls.filter((c) => c.endsWith("/auth/refresh")).length;

  it("is refreshed once, and the message is sent again", async () => {
    const { api, calls } = expiring();
    expect(await sendMessage(CHAT, "Salut", KEY, api)).toMatchObject({ ok: true, message: { id: "new" } });
    expect(refreshes(calls)).toBe(1);
    expect(calls.filter((c) => c.endsWith("/messages"))).toHaveLength(2);
  });

  it("is refreshed once for calls made at the same time", async () => {
    const { api, calls } = expiring();
    const [page, read, live] = await Promise.all([
      loadMessages(CHAT, undefined, api),
      markRead(CHAT, api),
      refreshSession(api),
    ]);
    expect(page).toMatchObject({ items: [{ id: "m1" }] });
    expect(read).toBe(true);
    expect(live).toBe(true);
    expect(refreshes(calls)).toBe(1);
  });

  it("gives the first answer when the refresh does not work", async () => {
    const api = createApiClient("http://api.test", async () =>
      Response.json({ status: 401 }, { status: 401 }),
    );
    expect(await loadMessages(CHAT, undefined, api)).toBe("failed");
    expect(await markRead(CHAT, api)).toBe(false);
  });
});

describe("sendMessage", () => {
  it("returns the message the server stored", async () => {
    let sent: unknown;
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      sent = await (input as Request).json();
      return Response.json(message("new"), { status: 201 });
    });
    const result = await sendMessage(CHAT, "Eu aduc mingea.", KEY, createApiClient("http://api.test", fetch));
    expect(result).toMatchObject({ ok: true, message: { id: "new" } });
    expect(sent).toEqual({ text: "Eu aduc mingea.", requestKey: KEY });
  });

  it("tells a closed chat and a chat that is not yours apart from other failures", async () => {
    const problem = (type: string, status: number) =>
      createApiClient("http://api.test", async () =>
        Response.json(
          { type: `https://courtal.app/problems/${type}`, title: "x", status },
          { status, headers: { "Content-Type": "application/problem+json" } },
        ),
      );
    expect(await sendMessage(CHAT, "x", KEY, problem("chat-closed", 409))).toEqual({
      ok: false,
      why: "closed",
    });
    expect(await sendMessage(CHAT, "x", KEY, problem("internal", 500))).toEqual({ ok: false, why: "failed" });
    // You left the game, or were removed.
    expect(await sendMessage(CHAT, "x", KEY, problem("chat-not-found", 404))).toEqual({
      ok: false,
      why: "gone",
    });
  });
});

describe("the Chats inbox", () => {
  const summary = {
    id: CHAT,
    gameId: "9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c",
    title: "Football 6v6",
    sportId: "football",
    startsAt: "2026-12-12T17:00:00Z",
    lastMessage: message("m1"),
    unread: true,
    readOnly: false,
  };

  it("loads my chats and how many are unread, as many as the API gives at once", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ items: [summary], nextCursor: null, unreadCount: 1 }),
    );
    const inbox = await loadChats(createApiClient("http://api.test", fetch));
    expect(inbox).toEqual({ chats: [summary], unreadCount: 1 });
    const asked = fetch.mock.calls[0][0];
    const url = new URL(asked instanceof Request ? asked.url : String(asked));
    expect(url.pathname).toBe("/api/v1/chats");
    expect(url.searchParams.get("limit")).toBe(String(INBOX_SIZE));
  });

  it("says so when they could not be loaded", async () => {
    const down = createApiClient("http://api.test", async () => new Response(null, { status: 503 }));
    expect(await loadChats(down)).toBe("failed");
    const offline = createApiClient("http://api.test", async () => {
      throw new TypeError("offline");
    });
    expect(await loadChats(offline)).toBe("failed");
  });
});
