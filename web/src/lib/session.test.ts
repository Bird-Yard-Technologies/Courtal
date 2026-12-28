import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "./api/client";
import {
  forgetSession,
  keepSessionFresh,
  navigation,
  noteSession,
  refreshSession,
  sessionFetch,
  signedInHint,
  STAMP_KEY,
  type RefreshOutcome,
} from "./session";

const NOW = Date.parse("2026-12-11T10:00:00Z");
const MINUTE = 60_000;

const stamp = () => JSON.parse(window.localStorage.getItem(STAMP_KEY) ?? "null") as unknown;
const markSignedIn = () => {
  document.cookie = "courtal_signed_in=1; Path=/";
};

/** A backend whose refresh answers with `refresh`, and remembers what it was asked. */
function backend(refresh: () => Response | Promise<Response>) {
  const calls: string[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL) => {
    const request = input as Request;
    const path = new URL(request.url).pathname;
    calls.push(`${request.method} ${path}`);
    if (path.endsWith("/auth/csrf")) return new Response(null, { status: 204 });
    return refresh();
  });
  const refreshes = () => calls.filter((call) => call.endsWith("/auth/refresh")).length;
  return { api: createApiClient("http://api.test", fetch), calls, refreshes };
}

const session = (expiresAt: string, date?: string) =>
  Response.json(
    { user: {}, newUser: false, accessTokenExpiresAt: expiresAt },
    date ? { headers: { Date: date } } : {},
  );
const problem = (status: number) => Response.json({ status }, { status });

let go: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  window.history.replaceState(null, "", "/games?sheet=game:42");
  go = vi.spyOn(navigation, "go").mockImplementation(() => {});
});

afterEach(() => {
  forgetSession();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("noteSession", () => {
  it("remembers until when the access token works, and marks the browser as signed in", () => {
    expect(signedInHint()).toBe(false);
    noteSession("2026-12-11T10:15:00Z");
    expect(stamp()).toEqual({ at: NOW, until: NOW + 15 * MINUTE });
    expect(signedInHint()).toBe(true);
  });

  it("goes by the server's clock, so a device with a wrong clock still refreshes on time", () => {
    // The device is two hours behind the server.
    noteSession(
      "2026-12-11T12:15:00Z",
      new Response(null, { headers: { Date: "Fri, 11 Dec 2026 12:00:00 GMT" } }),
    );
    expect(stamp()).toEqual({ at: NOW, until: NOW + 15 * MINUTE });
  });

  it("does not guess when the answer has no time, or one in the past (the mock server)", () => {
    noteSession("2026-12-08T09:45:00Z");
    expect(stamp()).toEqual({ at: NOW, until: null });
    noteSession(undefined);
    expect(stamp()).toEqual({ at: NOW, until: null });
    expect(signedInHint()).toBe(true);
  });

  it("is forgotten on sign-out", () => {
    noteSession("2026-12-11T10:15:00Z");
    forgetSession();
    expect(stamp()).toBeNull();
    expect(signedInHint()).toBe(false);
  });
});

describe("refreshSession", () => {
  it("gets a new session and remembers it", async () => {
    markSignedIn();
    const { api, calls } = backend(() => session("2026-12-11T10:15:00Z"));
    expect(await refreshSession(api)).toBe("fresh");
    expect(calls).toEqual(["GET /api/v1/auth/csrf", "POST /api/v1/auth/refresh"]);
    expect(stamp()).toEqual({ at: NOW, until: NOW + 15 * MINUTE });
    expect(go).not.toHaveBeenCalled();
  });

  it("is one refresh for calls made at the same time, and a new one later", async () => {
    const { api, refreshes } = backend(() => session("2026-12-11T10:15:00Z"));
    expect(await Promise.all([refreshSession(api), refreshSession(api), refreshSession(api)])).toEqual([
      "fresh",
      "fresh",
      "fresh",
    ]);
    expect(refreshes()).toBe(1);
    await refreshSession(api);
    expect(refreshes()).toBe(2);
  });

  it("sends the person to Welcome back when the session is over, remembering the page", async () => {
    noteSession("2026-12-11T10:15:00Z");
    window.localStorage.setItem("courtal.draft.organise", "a half-filled game");
    const { api } = backend(() => problem(401));
    expect(await refreshSession(api)).toBe("ended");
    expect(window.localStorage.getItem("courtal.draft.organise")).toBe("a half-filled game");
    expect(go).toHaveBeenCalledExactlyOnceWith(
      "/welcome?session=expired&next=%2Fgames%3Fsheet%3Dgame%3A42&sheet=signin",
    );
    expect(signedInHint()).toBe(false);
    expect(stamp()).toBeNull();
  });

  it("keeps the language the address names", async () => {
    window.history.replaceState(null, "", "/ro/profile");
    markSignedIn();
    expect(await refreshSession(backend(() => problem(401)).api)).toBe("ended");
    expect(go).toHaveBeenCalledExactlyOnceWith(
      "/ro/welcome?session=expired&next=%2Fro%2Fprofile&sheet=signin",
    );
  });

  it("stays on a page that needs no account", async () => {
    window.history.replaceState(null, "", "/welcome");
    markSignedIn();
    expect(await refreshSession(backend(() => problem(401)).api)).toBe("ended");
    expect(go).not.toHaveBeenCalled();
    expect(signedInHint()).toBe(false);
  });

  it("does not send a visitor who never signed in anywhere", async () => {
    expect(await refreshSession(backend(() => problem(401)).api)).toBe("ended");
    expect(go).not.toHaveBeenCalled();
  });

  it("keeps the session when the backend gives no answer this time", async () => {
    noteSession("2026-12-11T10:15:00Z");
    expect(await refreshSession(backend(() => problem(503)).api)).toBe("failed");
    const offline = backend(() => {
      throw new TypeError("offline");
    });
    expect(await refreshSession(offline.api)).toBe("failed");
    expect(go).not.toHaveBeenCalled();
    expect(signedInHint()).toBe(true);
  });

  it("waits its turn among the tabs, and skips the call when another tab got the new session", async () => {
    markSignedIn();
    const names: string[] = [];
    vi.stubGlobal("navigator", {
      locks: {
        async request(name: string, work: () => Promise<unknown>) {
          names.push(name);
          // While this tab waited, another one refreshed.
          vi.setSystemTime(NOW + 200);
          window.localStorage.setItem(STAMP_KEY, JSON.stringify({ at: NOW + 100, until: NOW + 15 * MINUTE }));
          return work();
        },
      },
    });
    const { api, refreshes } = backend(() => session("2026-12-11T10:15:00Z"));
    expect(await refreshSession(api)).toBe("fresh");
    expect(names).toEqual(["courtal-session-refresh"]);
    expect(refreshes()).toBe(0);
  });
});

describe("sessionFetch", () => {
  /** An API that answers 401 until the session is refreshed. */
  function expiring(outcome: RefreshOutcome = "fresh") {
    let fresh = false;
    const sent: string[] = [];
    const inner = vi.fn(async (request: Request) => {
      sent.push(`${request.method} ${new URL(request.url).pathname} ${await request.text()}`.trim());
      return fresh ? Response.json({ ok: true }) : problem(401);
    });
    const refresh = vi.fn(async () => {
      fresh = outcome === "fresh";
      return outcome;
    });
    return { fetch: sessionFetch(inner, refresh), refresh, sent };
  }

  it("gets a new session and makes the call again, with what it sent", async () => {
    markSignedIn();
    const { fetch, refresh, sent } = expiring();
    const response = await fetch("http://api.test/api/v1/games", {
      method: "POST",
      body: JSON.stringify({ sportId: "tennis" }),
    });
    expect(response.status).toBe(200);
    expect(refresh).toHaveBeenCalledOnce();
    expect(sent).toEqual([
      'POST /api/v1/games {"sportId":"tennis"}',
      'POST /api/v1/games {"sportId":"tennis"}',
    ]);
  });

  it("gives the first answer when the session cannot be refreshed", async () => {
    markSignedIn();
    for (const outcome of ["ended", "failed"] as const) {
      const { fetch, sent } = expiring(outcome);
      expect((await fetch("http://api.test/api/v1/me")).status).toBe(401);
      expect(sent).toHaveLength(1);
    }
  });

  it("makes the call once more only: a 401 after a new session is the answer", async () => {
    markSignedIn();
    const inner = vi.fn(async () => problem(401));
    const refresh = vi.fn(async (): Promise<RefreshOutcome> => "fresh");
    expect((await sessionFetch(inner, refresh)("http://api.test/api/v1/me")).status).toBe(401);
    expect(inner).toHaveBeenCalledTimes(2);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("gets a new session first when the access token has run out", async () => {
    noteSession("2026-12-11T10:15:00Z");
    vi.setSystemTime(NOW + 15 * MINUTE - 1000);
    const { fetch, refresh, sent } = expiring();
    expect((await fetch("http://api.test/api/v1/me")).status).toBe(200);
    expect(refresh).toHaveBeenCalledOnce();
    expect(sent).toEqual(["GET /api/v1/me"]);
  });

  it("leaves a signed-out visitor's calls alone", async () => {
    const { fetch, refresh } = expiring();
    expect((await fetch("http://api.test/api/v1/invites/abc")).status).toBe(401);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("leaves the sign-in calls alone: their 401 means wrong email or password", async () => {
    markSignedIn();
    const { fetch, refresh } = expiring();
    expect((await fetch("http://api.test/api/v1/auth/sign-in", { method: "POST" })).status).toBe(401);
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("keepSessionFresh", () => {
  let visibility: "visible" | "hidden";

  beforeEach(() => {
    visibility = "visible";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  });

  /** A refresh that gives a new 15 minute session each time. */
  const renewing = () =>
    vi.fn(async (): Promise<RefreshOutcome> => {
      noteSession(new Date(Date.now() + 15 * MINUTE).toISOString());
      return "fresh";
    });

  it("refreshes a minute before the access token runs out, again and again", async () => {
    noteSession("2026-12-11T10:15:00Z");
    const refresh = renewing();
    const stop = keepSessionFresh(refresh);
    await vi.advanceTimersByTimeAsync(14 * MINUTE - 1);
    expect(refresh).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(refresh).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(14 * MINUTE);
    expect(refresh).toHaveBeenCalledTimes(2);
    stop();
    await vi.advanceTimersByTimeAsync(30 * MINUTE);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("refreshes at once when a page opens after the access token ran out", async () => {
    noteSession("2026-12-11T10:15:00Z");
    vi.setSystemTime(NOW + 24 * 60 * MINUTE);
    const refresh = renewing();
    const stop = keepSessionFresh(refresh);
    await vi.advanceTimersByTimeAsync(0);
    expect(refresh).toHaveBeenCalledOnce();
    stop();
  });

  it("refreshes halfway through a short-lived session", async () => {
    noteSession("2026-12-11T10:00:40Z");
    const refresh = renewing();
    const stop = keepSessionFresh(refresh);
    await vi.advanceTimersByTimeAsync(19_999);
    expect(refresh).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(refresh).toHaveBeenCalledOnce();
    stop();
  });

  it("waits while the page is in the background, and refreshes when it is looked at again", async () => {
    noteSession("2026-12-11T10:15:00Z");
    const refresh = renewing();
    const stop = keepSessionFresh(refresh);
    visibility = "hidden";
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(refresh).not.toHaveBeenCalled();
    visibility = "visible";
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);
    expect(refresh).toHaveBeenCalledOnce();
    stop();
  });

  it("tries again half a minute after a refresh that got no answer", async () => {
    noteSession("2026-12-11T10:15:00Z");
    const refresh = vi.fn(async (): Promise<RefreshOutcome> => "failed");
    const stop = keepSessionFresh(refresh);
    await vi.advanceTimersByTimeAsync(14 * MINUTE);
    expect(refresh).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(refresh).toHaveBeenCalledTimes(2);
    stop();
  });

  it("does nothing when it is not known when the access token runs out, or nobody is signed in", async () => {
    const refresh = renewing();
    const stop = keepSessionFresh(refresh);
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    noteSession(undefined);
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(refresh).not.toHaveBeenCalled();
    stop();
  });

  it("follows a session another tab refreshed", async () => {
    noteSession("2026-12-11T10:15:00Z");
    const refresh = renewing();
    const stop = keepSessionFresh(refresh);
    await vi.advanceTimersByTimeAsync(10 * MINUTE);
    const next = JSON.stringify({ at: Date.now(), until: Date.now() + 15 * MINUTE });
    window.localStorage.setItem(STAMP_KEY, next);
    window.dispatchEvent(new StorageEvent("storage", { key: STAMP_KEY, newValue: next }));
    await vi.advanceTimersByTimeAsync(13 * MINUTE);
    expect(refresh).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(refresh).toHaveBeenCalledOnce();
    stop();
  });

  it("leaves for Welcome when another tab signs out", () => {
    noteSession("2026-12-11T10:15:00Z");
    const stop = keepSessionFresh(renewing());
    window.dispatchEvent(new StorageEvent("storage", { key: "something-else", newValue: null }));
    expect(go).not.toHaveBeenCalled();
    window.dispatchEvent(new StorageEvent("storage", { key: STAMP_KEY, newValue: null }));
    expect(go).toHaveBeenCalledExactlyOnceWith("/welcome");
    stop();
  });
});
