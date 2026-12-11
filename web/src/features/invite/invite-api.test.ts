import { afterEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "@/lib/api/client";

import { footballInvite } from "./fixtures";
import { joinInvite, loadInvite } from "./invite-api";

type Call = { path: string; method: string; body: unknown; headers: Headers };

/** A backend that answers every call the same way, and remembers what it was asked. */
function backend(status: number, body?: unknown) {
  const calls: Call[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const text = await request.text();
    calls.push({
      path: new URL(request.url).pathname,
      method: request.method,
      body: text ? JSON.parse(text) : undefined,
      headers: request.headers,
    });
    return new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { "Content-Type": status < 300 ? "application/json" : "application/problem+json" },
    });
  });
  return { api: createApiClient("http://api.test", fetch), calls };
}

const problem = (type: string, status: number) => ({
  type: `https://courtal.app/problems/${type}`,
  title: type,
  status,
});

describe("reading an invite", () => {
  it("asks for the game in the page's language, with the visitor's address on the server", async () => {
    const invite = footballInvite();
    const { api, calls } = backend(200, invite);
    expect(await loadInvite(api, "7KQ2", "ro", { "X-Forwarded-For": "203.0.113.7" })).toEqual({
      kind: "ok",
      invite,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].path).toBe("/api/v1/public/invites/7KQ2");
    expect(calls[0].headers.get("Accept-Language")).toBe("ro");
    expect(calls[0].headers.get("X-Forwarded-For")).toBe("203.0.113.7");
  });

  it("tells a link that leads to no game from an API that did not answer", async () => {
    expect(await loadInvite(backend(404, problem("invite-not-found", 404)).api, "ZZZZ", "en")).toEqual({
      kind: "missing",
    });
    expect(await loadInvite(backend(429, problem("too-many-requests", 429)).api, "7KQ2", "en")).toEqual({
      kind: "failed",
    });
    const down = createApiClient("http://api.test", () => Promise.reject(new TypeError("offline")));
    expect(await loadInvite(down, "7KQ2", "en")).toEqual({ kind: "failed" });
  });
});

describe("joining from an invite", () => {
  afterEach(() => {
    document.cookie = "XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
  });

  it("sends the spot with the CSRF token, and says whether the person is in or asked", async () => {
    document.cookie = "XSRF-TOKEN=token-1; path=/";
    const result = { gameId: "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a", status: "accepted", positionId: "def" };
    const { api, calls } = backend(200, result);
    expect(await joinInvite(api, "7KQ2", { positionId: "def" })).toEqual({ ok: true, result });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      path: "/api/v1/invites/7KQ2/join",
      method: "POST",
      body: { positionId: "def" },
    });
    expect(calls[0].headers.get("X-XSRF-TOKEN")).toBe("token-1");
  });

  it.each([
    [401, "unauthorized", "sign-in"],
    [404, "invite-not-found", "missing"],
    [409, "position-full", "position-full"],
    [409, "game-full", "game-full"],
    [409, "game-cancelled", "game-cancelled"],
    [409, "game-past", "game-past"],
    [409, "already-joined", "already-joined"],
    [409, "something-new", "failed"],
    [400, "validation", "failed"],
    [429, "too-many-requests", "failed"],
    [500, "internal", "failed"],
  ])("reads a %i %s as %s", async (status, type, why) => {
    document.cookie = "XSRF-TOKEN=token-1; path=/";
    const { api } = backend(status, problem(type, status));
    expect(await joinInvite(api, "7KQ2", { positionId: "def" })).toEqual({ ok: false, why });
  });

  it("fails without throwing when the API cannot be reached", async () => {
    document.cookie = "XSRF-TOKEN=token-1; path=/";
    const down = createApiClient("http://api.test", () => Promise.reject(new TypeError("offline")));
    expect(await joinInvite(down, "7KQ2", { positionId: "def" })).toEqual({ ok: false, why: "failed" });
  });
});
