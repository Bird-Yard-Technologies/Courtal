"use client";

import { browserApi, csrfHeaders } from "@/lib/api/browser";

import { isIOS, keyBytes, type PushFacts } from "./push-support";

/** The service worker's address (src/app/sw.js/route.ts). It must be at the top of the site to cover every page. */
const WORKER = "/sw.js";

function supported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    "serviceWorker" in navigator &&
    typeof window !== "undefined" &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/*
 * One at a time, in the order they were asked for: turning push off (on sign-out, for one) waits for a
 * sign-up that is still on its way to the backend, so the backend ends with what happened last.
 */
let queue: Promise<unknown> = Promise.resolve();

function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => undefined);
  return next;
}

/** This browser's push sign-up, if it has one. Never registers the service worker. */
async function subscription(): Promise<PushSubscription | null> {
  if (!supported()) return null;
  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    return (await registration?.pushManager.getSubscription()) ?? null;
  } catch {
    return null;
  }
}

/** What the browser says about push, with whether the server sends it. */
export async function readPushFacts(serverKey: boolean): Promise<PushFacts> {
  const works = supported();
  const standalone =
    typeof window !== "undefined" &&
    (window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true);
  return {
    supported: works,
    iOS:
      typeof navigator !== "undefined" &&
      isIOS(navigator.userAgent, navigator.platform, navigator.maxTouchPoints),
    standalone,
    serverKey,
    permission: works ? Notification.permission : "default",
    subscribed: works ? (await subscription()) !== null : false,
  };
}

/** Tells the backend about this browser's sign-up. False when it would not take it. */
async function send(signUp: PushSubscription): Promise<boolean> {
  const { endpoint, keys } = signUp.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) return false;
  try {
    const api = browserApi();
    const { response } = await api.POST("/api/v1/me/push-subscriptions", {
      body: { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } },
      headers: await csrfHeaders(api),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Turns push on in this browser. Call it from a tap: the browser only asks its question then.
 * - `on`: this browser now gets push;
 * - `blocked`: the person said no, now or before;
 * - `dismissed`: they closed the browser's question without answering;
 * - `failed`: something else went wrong, and push stays off.
 */
export async function turnPushOn(publicKey: string): Promise<"on" | "blocked" | "dismissed" | "failed"> {
  if (!supported()) return "failed";
  let permission: NotificationPermission;
  try {
    // First, before anything else is waited for: Safari only shows its question straight from a tap.
    permission = await Notification.requestPermission();
  } catch {
    return "failed";
  }
  if (permission === "denied") return "blocked";
  if (permission !== "granted") return "dismissed";

  return inTurn(async () => {
    try {
      await navigator.serviceWorker.register(WORKER, { scope: "/" });
      const registration = await navigator.serviceWorker.ready;
      const signUp =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes(publicKey),
        }));
      if (await send(signUp)) return "on";
      // The backend does not know this browser, so nothing would arrive: do not leave it half on.
      await signUp.unsubscribe().catch(() => false);
      return "failed";
    } catch {
      return "failed";
    }
  });
}

/**
 * Turns push off in this browser: the backend forgets it and the browser's sign-up ends. True when push
 * is off here afterwards, also when it already was.
 */
export function turnPushOff(): Promise<boolean> {
  return inTurn(async () => {
    const signUp = await subscription();
    if (!signUp) return true;
    try {
      const api = browserApi();
      await api.DELETE("/api/v1/me/push-subscriptions", {
        params: { query: { endpoint: signUp.endpoint } },
        headers: await csrfHeaders(api),
      });
    } catch {
      // The backend drops a sign-up by itself once the push service says it ended.
    }
    try {
      return await signUp.unsubscribe();
    } catch {
      return false;
    }
  });
}

/**
 * Ends this browser's sign-up without telling the backend: after the account was deleted, the backend has
 * already forgotten it, and the next person to sign in here starts with push off.
 */
export function endPushSignUp(): Promise<void> {
  return inTurn(async () => {
    const signUp = await subscription();
    await signUp?.unsubscribe().catch(() => false);
  });
}

/**
 * Tells the backend about a sign-up this browser already has, when the app opens: it may have a new
 * address since last time, or have belonged to someone else who used this browser.
 */
export function keepPushSignUp(): Promise<void> {
  return inTurn(async () => {
    if (!supported() || Notification.permission !== "granted") return;
    const signUp = await subscription();
    if (signUp) await send(signUp);
  });
}
