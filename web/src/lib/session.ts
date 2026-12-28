import { createApiClient, type ApiClient } from "./api/client";
import { csrfHeadersFor, readCookie } from "./api/csrf";
import { forgetDrafts } from "./draft";
import { isLanguage, LANGUAGE_COOKIE } from "./language";
import { needsAccountOn } from "./management-host";
import { SIGNED_IN_COOKIE, SIGNED_IN_MAX_AGE, welcomeAddress } from "./session-paths";

/*
 * The signed-in session in the browser (E2-S9).
 *
 * The backend keeps the session in two httpOnly cookies that scripts cannot read: the access token, which
 * lasts about 15 minutes, and the refresh token, which gets a new pair. This file keeps the session going
 * without the person noticing:
 * - every API call that finds the access token run out gets a new session and is made again;
 * - while a page is open, the session is refreshed shortly before the access token runs out;
 * - when the session cannot be refreshed any more, the person lands on Welcome back with a short message,
 *   and returns to the page they were on once signed in.
 *
 * A refresh token works once, and using an old one signs the person out everywhere. So only one refresh
 * runs at a time: one per tab, and one tab at a time (a Web Lock).
 */

/** How a refresh ended: a new session, no session any more, or no answer this time. */
export type RefreshOutcome = "fresh" | "ended" | "failed";

/** When this browser last got a session, and until when its access token works, by this device's clock. */
type Stamp = { at: number; until: number | null };

/** localStorage, so every tab knows, and a reload does too. */
export const STAMP_KEY = "courtal.session";
const LOCK = "courtal-session-refresh";

/** A session is refreshed this long before its access token runs out, or halfway if it is shorter-lived. */
export const REFRESH_AHEAD_MS = 60_000;
/** A call made this close to the end gets a new session first, instead of a 401. */
const STALE_MS = 5_000;
/** After a refresh that got no answer, the next try. */
const RETRY_MS = 30_000;
const REFRESH_TIMEOUT_MS = 15_000;
/** The longest wait a timer takes. */
const MAX_TIMER_MS = 2 ** 31 - 1;

/** Leaving the page, in one place so tests can watch it. */
export const navigation = {
  /** Replaces the page in the history, so Back does not return to it. */
  go(address: string) {
    window.location.replace(address);
  },
  /** Keeps the page in the history, so Back returns to it. */
  open(address: string) {
    window.location.assign(address);
  },
  /** Loads the same page afresh. */
  reload() {
    window.location.reload();
  },
};

const listeners = new Set<() => void>();
let running: Promise<RefreshOutcome> | null = null;
let ownApi: ApiClient | undefined;

/** A client without the refreshing `fetch` below, for the refresh call itself. */
function authApi(): ApiClient {
  ownApi ??= createApiClient("");
  return ownApi;
}

function readStamp(): Stamp | null {
  try {
    const stamp = JSON.parse(window.localStorage.getItem(STAMP_KEY) ?? "null") as Partial<Stamp> | null;
    if (!stamp || typeof stamp.at !== "number") return null;
    return { at: stamp.at, until: typeof stamp.until === "number" ? stamp.until : null };
  } catch {
    // No storage (some private windows): the session still refreshes when a call answers 401.
    return null;
  }
}

function writeStamp(stamp: Stamp | null) {
  try {
    if (stamp) window.localStorage.setItem(STAMP_KEY, JSON.stringify(stamp));
    else window.localStorage.removeItem(STAMP_KEY);
  } catch {
    // See readStamp.
  }
  for (const listener of listeners) listener();
}

/** The same scope as the server gives the cookie in src/proxy.ts, so the two replace each other. */
export function cookieScope(): string {
  return `Path=/; SameSite=Lax${window.location.protocol === "https:" ? "; Secure" : ""}`;
}

/** Whether this browser signed in and has not signed out since (the website's own cookie). */
export function signedInHint(): boolean {
  return readCookie(SIGNED_IN_COOKIE, document.cookie) !== null;
}

/**
 * Records a new session, after signing in or refreshing. `expiresAt` is the answer's
 * `accessTokenExpiresAt`; how long that is from now is worked out with the answer's own `Date`, so a
 * phone with a wrong clock still refreshes on time.
 */
export function noteSession(expiresAt: string | null | undefined, response?: Response) {
  const now = Date.now();
  const server = Date.parse(response?.headers.get("date") ?? "");
  const lifetime = Date.parse(expiresAt ?? "") - (Number.isFinite(server) ? server : now);
  // The server sets this cookie again with every page (src/proxy.ts); until then, this one opens them.
  document.cookie = `${SIGNED_IN_COOKIE}=1; Max-Age=${SIGNED_IN_MAX_AGE}; ${cookieScope()}`;
  writeStamp({ at: now, until: Number.isFinite(lifetime) && lifetime > 0 ? now + lifetime : null });
}

/**
 * Forgets the session in this browser: after signing out, deleting the account, or when the session
 * cannot be refreshed. The backend clears its own cookies; other open tabs leave for Welcome.
 *
 * @param keepTyped keep what they were filling in: the session ran out, they did not sign out. It comes back
 * for the same person only (COURTAL-403).
 */
export function forgetSession({ keepTyped = false } = {}) {
  document.cookie = `${SIGNED_IN_COOKIE}=; Max-Age=0; ${cookieScope()}`;
  // Signed out, the browser's language decides again (decision D4).
  document.cookie = `${LANGUAGE_COOKIE}=; Max-Age=0; ${cookieScope()}`;
  writeStamp(null);
  if (!keepTyped) forgetDrafts();
}

/** Runs one refresh at a time across the browser's tabs, where the browser can (Web Locks). */
async function oneTabAtATime<T>(work: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (!locks) return work();
  return locks.request(LOCK, work) as Promise<T>;
}

async function refreshOnce(api: ApiClient, asked: number): Promise<RefreshOutcome> {
  const wasSignedIn = signedInHint();
  let outcome: RefreshOutcome;
  try {
    outcome = await oneTabAtATime(async (): Promise<RefreshOutcome> => {
      // Another tab got a new session while this one waited for its turn.
      const stamp = readStamp();
      if (stamp && stamp.at > asked) return "fresh";
      const { data, response } = await api.POST("/api/v1/auth/refresh", {
        headers: await csrfHeadersFor(api),
        ...(typeof AbortSignal.timeout === "function"
          ? { signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS) }
          : {}),
      });
      if (response.ok) {
        noteSession(data?.accessTokenExpiresAt, response);
        return "fresh";
      }
      return response.status === 401 ? "ended" : "failed";
    });
  } catch {
    outcome = "failed";
  }
  if (outcome === "ended" && wasSignedIn) endSession();
  return outcome;
}

/**
 * Gets a new session from the refresh cookie. Calls made at the same time share one refresh. When the
 * answer is that the session is over, the person is sent to Welcome back.
 *
 * @param api the client to refresh with, for tests.
 */
export function refreshSession(api: ApiClient = authApi()): Promise<RefreshOutcome> {
  running ??= refreshOnce(api, Date.now()).finally(() => {
    running = null;
  });
  return running;
}

/** The session is over: forget it, and from a page that needs an account, go to Welcome back. */
function endSession() {
  forgetSession({ keepTyped: true });
  const { host, pathname, search, hash } = window.location;
  if (!needsAccountOn(host, pathname)) return;
  const named = pathname.split("/")[1];
  navigation.go(
    welcomeAddress(`${pathname}${search}${hash}`, {
      expired: true,
      ...(isLanguage(named) ? { language: named } : {}),
    }),
  );
}

/** Whether the access token has run out, or is about to, as far as this browser knows. */
function isStale(): boolean {
  const stamp = readStamp();
  return stamp?.until != null && Date.now() >= stamp.until - STALE_MS;
}

/** The API calls whose 401 means "the session ran out": not the sign-in calls, whose 401 means "wrong". */
function watched(request: Request): boolean {
  return signedInHint() && !new URL(request.url).pathname.startsWith("/api/v1/auth/");
}

/**
 * A `fetch` for the API client that keeps the session going: a call made after the access token ran out
 * first gets a new session, and a call answered 401 gets one and is made once more. A signed-out visitor's
 * calls go out as they are.
 *
 * @param inner the `fetch` to call, for tests. By default the browser's, looked up at each call.
 */
export function sessionFetch(
  inner: (request: Request) => Promise<Response> = (request) => globalThis.fetch(request),
  refresh: () => Promise<RefreshOutcome> = () => refreshSession(),
): typeof fetch {
  return async (input, init) => {
    const request = input instanceof Request && !init ? input : new Request(input, init);
    if (!watched(request)) return inner(request);
    if (isStale()) await refresh();
    // A request can be sent once, so keep a copy for the second try.
    const again = request.clone();
    const response = await inner(request);
    if (response.status !== 401 || (await refresh()) !== "fresh") return response;
    return inner(again);
  };
}

/**
 * Keeps the session fresh while a page is open and visible: a new session shortly before the access token
 * runs out. A page in the background waits until it is looked at again. Also leaves for Welcome when
 * another tab signs out. Returns what stops it.
 */
export function keepSessionFresh(refresh: () => Promise<RefreshOutcome> = () => refreshSession()) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const plan = () => {
    clearTimeout(timer);
    if (stopped) return;
    const stamp = readStamp();
    if (stamp?.until == null || !signedInHint()) return;
    const ahead = Math.min(REFRESH_AHEAD_MS, (stamp.until - stamp.at) / 2);
    const wait = stamp.until - ahead - Date.now();
    if (wait > 0) {
      timer = setTimeout(plan, Math.min(wait, MAX_TIMER_MS));
      return;
    }
    if (document.visibilityState !== "visible") return;
    // A new session writes a new stamp, which plans the next refresh.
    void refresh().then((outcome) => {
      if (outcome === "failed" && !stopped) timer = setTimeout(plan, RETRY_MS);
    });
  };

  const onStorage = (event: StorageEvent) => {
    if (event.key !== STAMP_KEY) return;
    // Another tab signed out, or its session ended.
    if (event.newValue === null && needsAccountOn(window.location.host, window.location.pathname)) {
      navigation.go(welcomeAddress(null));
    } else plan();
  };

  listeners.add(plan);
  window.addEventListener("storage", onStorage);
  window.addEventListener("pageshow", plan);
  document.addEventListener("visibilitychange", plan);
  plan();

  return () => {
    stopped = true;
    clearTimeout(timer);
    listeners.delete(plan);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("pageshow", plan);
    document.removeEventListener("visibilitychange", plan);
  };
}
