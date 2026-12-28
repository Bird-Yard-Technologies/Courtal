import type { Page, Route } from "@playwright/test";

/*
 * Stand-ins for push (COURTAL-80). No test browser can sign up with a real push service, and the engines
 * differ in what they support, so the tests give every engine the same browser side: a permission the test
 * decides, a service worker registration and a push sign-up. The backend side is played with page.route.
 */

/** The browser's sign-up the stand-in hands out, as `subscription.toJSON()` gives it. */
export const SUBSCRIPTION = {
  endpoint: "https://fcm.googleapis.com/fcm/send/e2e-browser",
  keys: {
    p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
    auth: "tBHItJI5svbpez7KI4CCXg",
  },
};

/** The server's public key in the tests: three bytes, 1 2 3, as base64url. */
export const PUBLIC_KEY = "AQID";

export type FakePush = {
  /** What the person told the browser so far. */
  permission?: "default" | "granted" | "denied";
  /** What they answer when the browser asks; "default" is closing the question. */
  answer?: "granted" | "denied" | "default";
  /** This browser is already signed up for push. */
  subscribed?: boolean;
  /** "none": a browser without push. "iphone": an iPhone in a browser tab, where push needs the Home Screen. */
  browser?: "push" | "none" | "iphone";
};

export type PushSeen = {
  permission: "default" | "granted" | "denied";
  subscribed: boolean;
  /** How often the browser's own question was asked. */
  asked: number;
  /** How often the service worker was registered, and from where. */
  registered: string[];
  /** The key `pushManager.subscribe` got, as bytes. */
  key: number[] | null;
};

/** Gives the page a browser side for push. What happens to it survives a reload, as in a real browser. */
export async function fakePush(page: Page, options: FakePush = {}) {
  await page.addInitScript(
    ({ options, subscription }) => {
      const STORE = "e2e-push";
      const saved = window.sessionStorage.getItem(STORE);
      const state = saved
        ? (JSON.parse(saved) as PushSeen)
        : {
            permission: options.permission ?? "default",
            subscribed: options.subscribed ?? false,
            asked: 0,
            registered: [] as string[],
            key: null as number[] | null,
          };
      const save = () => window.sessionStorage.setItem(STORE, JSON.stringify(state));
      save();
      const w = window as unknown as Record<string, unknown>;

      if (options.browser === "none" || options.browser === "iphone") {
        delete w.PushManager;
        delete w.Notification;
        // Whatever phone the test's project stands for, the page sees the one the test asked for.
        const userAgent =
          options.browser === "iphone"
            ? "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
            : "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/49.0 Safari/537.36";
        Object.defineProperty(Navigator.prototype, "userAgent", { get: () => userAgent });
        Object.defineProperty(Navigator.prototype, "platform", {
          get: () => (options.browser === "iphone" ? "iPhone" : "Linux x86_64"),
        });
        return;
      }

      const signUp = {
        endpoint: subscription.endpoint,
        toJSON: () => subscription,
        unsubscribe: async () => {
          state.subscribed = false;
          save();
          return true;
        },
      };
      const registration = {
        pushManager: {
          getSubscription: async () => (state.subscribed ? signUp : null),
          subscribe: async (asked: { applicationServerKey: ArrayBufferView }) => {
            const key = asked.applicationServerKey;
            state.key = Array.from(new Uint8Array(key.buffer, key.byteOffset, key.byteLength));
            state.subscribed = true;
            save();
            return signUp;
          },
        },
      };
      // An event target, so the page can listen for the service worker's messages and a test can send one.
      const container = Object.assign(new EventTarget(), {
        register: async (url: string) => {
          state.registered.push(url);
          save();
          return registration;
        },
        getRegistration: async () =>
          state.registered.length > 0 || state.subscribed ? registration : undefined,
        ready: Promise.resolve(registration),
      });
      Object.defineProperty(Navigator.prototype, "serviceWorker", {
        get: () => container,
        configurable: true,
      });
      w.PushManager = function PushManager() {};
      w.Notification = {
        get permission() {
          return state.permission;
        },
        requestPermission: async () => {
          state.asked += 1;
          if (state.permission === "default") state.permission = options.answer ?? "granted";
          save();
          return state.permission;
        },
      };
    },
    { options, subscription: SUBSCRIPTION },
  );
}

/** What happened on the browser side so far. */
export const pushSeen = (page: Page) =>
  page.evaluate(() => JSON.parse(window.sessionStorage.getItem("e2e-push") ?? "null") as PushSeen);

/** What a tap on a notification sends to an open page (service-worker.ts). */
export const tapNotification = (page: Page, sheet: string) =>
  page.evaluate((data) => navigator.serviceWorker.dispatchEvent(new MessageEvent("message", { data })), {
    type: "courtal:open-sheet",
    sheet,
  });

const TYPES = [
  "join_request",
  "request_accepted",
  "request_declined",
  "game_changed",
  "game_cancelled",
  "chat_message",
  "match_found",
  "payment_request",
  "payment_reminder",
  "next_occurrence",
  // COURTAL-173: who comes and goes, and the reminders.
  "player_left",
  "player_joined",
  "removed_from_game",
  "added_to_game",
  "game_reminder",
  "confirm_reminder",
  // COURTAL-177: groups and their sign-up.
  "group_join_request",
  "group_invitation",
  "group_request_accepted",
  "sign_up_open",
  "sign_up_result",
  "spot_offer",
  "spot_filled",
  "sign_up_reminder",
  // COURTAL-193: the minimum to play.
  "not_enough_players",
] as const;

export type NotificationsServer = {
  items: { type: string; email: boolean; push: boolean }[];
  /** The server's public key; null for a server that sends no push. */
  publicKey: string | null;
  /** The browsers signed up for push, by endpoint. */
  subscriptions: string[];
  /** The requests that changed something, as "METHOD path" with their body. */
  writes: { method: string; path: string; body: unknown }[];
  failLoad: boolean;
  failWrites: boolean;
};

/** Plays the backend's notification settings and push sign-ups, with the defaults of a new account. */
export async function setUpNotifications(
  page: Page,
  changes: Partial<Pick<NotificationsServer, "publicKey" | "subscriptions">> = {},
): Promise<NotificationsServer> {
  const server: NotificationsServer = {
    items: TYPES.map((type) => ({ type, email: type !== "chat_message", push: true })),
    publicKey: changes.publicKey === undefined ? PUBLIC_KEY : changes.publicKey,
    subscriptions: changes.subscriptions ?? [],
    writes: [],
    failLoad: false,
    failWrites: false,
  };
  const problem = { status: 500, contentType: "application/problem+json", json: { status: 500 } };
  const record = (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const body = request.postData();
    server.writes.push({
      method: request.method(),
      path: url.pathname + url.search,
      body: body ? JSON.parse(body) : null,
    });
  };
  const settings = () => ({ items: server.items, pushPublicKey: server.publicKey });

  await page.route("**/api/v1/auth/csrf", (route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/me/notification-settings", (route) => {
    if (route.request().method() === "GET") {
      return server.failLoad ? route.fulfill(problem) : route.fulfill({ json: settings() });
    }
    record(route);
    if (server.failWrites) return route.fulfill(problem);
    const { items } = route.request().postDataJSON() as { items: NotificationsServer["items"] };
    server.items = server.items.map((item) => items.find((one) => one.type === item.type) ?? item);
    return route.fulfill({ json: settings() });
  });
  await page.route("**/api/v1/me/push-subscriptions**", (route) => {
    record(route);
    if (server.failWrites) return route.fulfill(problem);
    if (route.request().method() === "POST") {
      const { endpoint } = route.request().postDataJSON() as { endpoint: string };
      if (!server.subscriptions.includes(endpoint)) server.subscriptions.push(endpoint);
    } else {
      const endpoint = new URL(route.request().url()).searchParams.get("endpoint");
      server.subscriptions = server.subscriptions.filter((one) => one !== endpoint);
    }
    return route.fulfill({ status: 204 });
  });
  return server;
}
