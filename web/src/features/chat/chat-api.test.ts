import { describe, expect, it, vi } from "vitest";

import { createApiClient } from "@/lib/api/client";

import { loadMissed, sendMessage } from "./chat-api";

const CHAT = "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e";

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

describe("loadMissed", () => {
  it("loads pages until it reaches a message already on screen", async () => {
    const { api, fetch } = pagedApi();
    const missed = await loadMissed(CHAT, new Set(["m3", "m2"]), api);
    expect(missed?.map((m) => m.id)).toEqual(["m6", "m5", "m4", "m3"]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("loads only the newest page when nothing is on screen yet", async () => {
    const { api, fetch } = pagedApi();
    expect((await loadMissed(CHAT, new Set(), api))?.map((m) => m.id)).toEqual(["m6", "m5"]);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("stops at the oldest page", async () => {
    const { api, fetch } = pagedApi();
    expect(await loadMissed(CHAT, new Set(["gone"]), api)).toHaveLength(6);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("gives null when the API cannot be reached", async () => {
    const api = createApiClient("http://api.test", async () => {
      throw new TypeError("offline");
    });
    expect(await loadMissed(CHAT, new Set(["m1"]), api)).toBeNull();
  });
});

describe("sendMessage", () => {
  it("returns the message the server stored", async () => {
    let sent: unknown;
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      sent = await (input as Request).json();
      return Response.json(message("new"), { status: 201 });
    });
    const result = await sendMessage(CHAT, "Eu aduc mingea.", createApiClient("http://api.test", fetch));
    expect(result).toMatchObject({ ok: true, message: { id: "new" } });
    expect(sent).toEqual({ text: "Eu aduc mingea." });
  });

  it("tells a closed chat apart from other failures", async () => {
    const problem = (type: string, status: number) =>
      createApiClient("http://api.test", async () =>
        Response.json(
          { type: `https://courtal.app/problems/${type}`, title: "x", status },
          { status, headers: { "Content-Type": "application/problem+json" } },
        ),
      );
    expect(await sendMessage(CHAT, "x", problem("chat-closed", 409))).toEqual({ ok: false, closed: true });
    expect(await sendMessage(CHAT, "x", problem("internal", 500))).toEqual({ ok: false, closed: false });
  });
});
