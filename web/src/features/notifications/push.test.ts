// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "@/lib/api/client";

import { endPushSignUp, keepPushSignUp, readPushFacts, turnPushOff, turnPushOn } from "./push";

// The browser client, with an address Node can fetch and whatever `fetch` the test stubs.
vi.mock("@/lib/api/browser", () => {
  const client = createApiClient("http://localhost", (input) => globalThis.fetch(input));
  return { browserApi: () => client, csrfHeaders: async () => ({}) };
});

const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc";
const KEYS = { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA", auth: "tBHItJI5svbpez7KI4CCXg" };

/** A stand-in for the browser's side of push: the permission, the service worker and the sign-up. */
function browser(start: {
  permission?: NotificationPermission;
  answer?: NotificationPermission;
  subscribed?: boolean;
}) {
  const state = {
    permission: start.permission ?? "default",
    subscribed: start.subscribed ?? false,
    registered: [] as string[],
    key: null as number[] | null,
    steps: [] as string[],
  };
  const signUp = {
    endpoint: ENDPOINT,
    toJSON: () => ({ endpoint: ENDPOINT, keys: KEYS }),
    unsubscribe: vi.fn(async () => {
      state.subscribed = false;
      return true;
    }),
  };
  const registration = {
    pushManager: {
      getSubscription: async () => (state.subscribed ? signUp : null),
      subscribe: vi.fn(async (options: { userVisibleOnly: boolean; applicationServerKey: Uint8Array }) => {
        state.key = Array.from(options.applicationServerKey);
        state.subscribed = true;
        return signUp;
      }),
    },
  };
  vi.stubGlobal("PushManager", function PushManager() {});
  vi.stubGlobal("Notification", {
    get permission() {
      return state.permission;
    },
    requestPermission: vi.fn(async () => {
      state.steps.push("asked");
      if (state.permission === "default") state.permission = start.answer ?? "granted";
      return state.permission;
    }),
  });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: {
      register: async (url: string) => {
        state.registered.push(url);
        return registration;
      },
      getRegistration: async () =>
        state.registered.length > 0 || state.subscribed ? registration : undefined,
      ready: Promise.resolve(registration),
    },
  });
  return { state, signUp, registration };
}

describe("push in this browser", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  /** The requests sent, as "METHOD path?query". */
  const sent = () =>
    fetchMock.mock.calls.map(([request]) => {
      const url = new URL((request as Request).url);
      return `${(request as Request).method} ${url.pathname}${url.search}`;
    });

  beforeEach(() => {
    fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "serviceWorker");
  });

  it("turns on: asks the browser first, registers the worker, signs up with the server's key and tells the backend", async () => {
    const { state } = browser({});
    expect(await turnPushOn("AQID")).toBe("on");
    expect(state.steps).toEqual(["asked"]);
    expect(state.registered).toEqual(["/sw.js"]);
    expect(state.key).toEqual([1, 2, 3]);
    expect(sent()).toEqual(["POST /api/v1/me/push-subscriptions"]);
    expect(await (fetchMock.mock.calls[0][0] as Request).json()).toEqual({ endpoint: ENDPOINT, keys: KEYS });
  });

  it("uses the sign-up the browser already has", async () => {
    const { registration } = browser({ permission: "granted", subscribed: true });
    expect(await turnPushOn("AQID")).toBe("on");
    expect(registration.pushManager.subscribe).not.toHaveBeenCalled();
    expect(sent()).toEqual(["POST /api/v1/me/push-subscriptions"]);
  });

  it("says blocked when the person says no, and registers nothing", async () => {
    const { state } = browser({ answer: "denied" });
    expect(await turnPushOn("AQID")).toBe("blocked");
    expect(state.registered).toEqual([]);
    expect(sent()).toEqual([]);
  });

  it("says dismissed when the browser's question is closed without an answer", async () => {
    browser({ answer: "default" });
    expect(await turnPushOn("AQID")).toBe("dismissed");
    expect(sent()).toEqual([]);
  });

  it("does not stay half on when the backend refuses the sign-up", async () => {
    const { state, signUp } = browser({});
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    expect(await turnPushOn("AQID")).toBe("failed");
    expect(signUp.unsubscribe).toHaveBeenCalled();
    expect(state.subscribed).toBe(false);
  });

  it("fails without push in the browser, asking nothing", async () => {
    expect(await turnPushOn("AQID")).toBe("failed");
    expect(sent()).toEqual([]);
  });

  it("turns off: the backend forgets this browser and the sign-up ends", async () => {
    const { state } = browser({ permission: "granted", subscribed: true });
    expect(await turnPushOff()).toBe(true);
    expect(sent()).toEqual([`DELETE /api/v1/me/push-subscriptions?endpoint=${encodeURIComponent(ENDPOINT)}`]);
    expect(state.subscribed).toBe(false);
  });

  it("ends the sign-up also when the backend cannot be reached", async () => {
    const { state } = browser({ permission: "granted", subscribed: true });
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    expect(await turnPushOff()).toBe(true);
    expect(state.subscribed).toBe(false);
  });

  it("has nothing to turn off without a sign-up, or without push in the browser", async () => {
    expect(await turnPushOff()).toBe(true);
    browser({ permission: "granted" });
    expect(await turnPushOff()).toBe(true);
    expect(sent()).toEqual([]);
  });

  it("ends the browser's sign-up after the account is deleted, asking the backend nothing", async () => {
    const { state } = browser({ permission: "granted", subscribed: true });
    await endPushSignUp();
    expect(state.subscribed).toBe(false);
    expect(sent()).toEqual([]);
    // Nothing to end is fine too.
    await endPushSignUp();
  });

  it("tells the backend again about a sign-up when the app opens", async () => {
    browser({ permission: "granted", subscribed: true });
    await keepPushSignUp();
    expect(sent()).toEqual(["POST /api/v1/me/push-subscriptions"]);
  });

  it("tells the backend nothing when push is off or blocked here", async () => {
    browser({ permission: "granted" });
    await keepPushSignUp();
    browser({ permission: "denied", subscribed: true });
    await keepPushSignUp();
    expect(sent()).toEqual([]);
  });

  it("signing out right after the app opens still ends with the backend forgetting this browser", async () => {
    browser({ permission: "granted", subscribed: true });
    let answer!: (response: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => (answer = resolve)));
    const kept = keepPushSignUp();
    const off = turnPushOff();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    // The sign-up is still on its way: turning off waits for it.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    answer(new Response(null, { status: 204 }));
    await Promise.all([kept, off]);
    expect(sent()).toEqual([
      "POST /api/v1/me/push-subscriptions",
      `DELETE /api/v1/me/push-subscriptions?endpoint=${encodeURIComponent(ENDPOINT)}`,
    ]);
  });

  it("reads what the browser says", async () => {
    expect(await readPushFacts(true)).toMatchObject({
      supported: false,
      permission: "default",
      subscribed: false,
    });
    browser({ permission: "granted", subscribed: true });
    expect(await readPushFacts(true)).toEqual({
      supported: true,
      iOS: false,
      standalone: false,
      serverKey: true,
      permission: "granted",
      subscribed: true,
    });
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
    expect((await readPushFacts(false)).standalone).toBe(true);
    expect((await readPushFacts(false)).serverKey).toBe(false);
  });
});
