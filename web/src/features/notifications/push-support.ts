import type { components } from "@/lib/api/schema";

export type NotificationType = components["schemas"]["NotificationType"];
export type NotificationSetting = components["schemas"]["NotificationSetting"];
export type NotificationSettings = components["schemas"]["NotificationSettings"];

/**
 * The notification types the settings list, in order: requests and who comes and goes, the game itself,
 * repeating games, groups and their sign-up (COURTAL-177), Find a match, payments and the chat
 * (COURTAL-176), with the minimum to play (COURTAL-193). A type the server does not list yet is left out.
 */
export const SHOWN_TYPES = [
  "join_request",
  "request_accepted",
  "request_declined",
  "player_joined",
  "player_left",
  "added_to_game",
  "removed_from_game",
  "game_changed",
  "game_cancelled",
  "game_reminder",
  "confirm_reminder",
  "next_occurrence",
  "group_join_request",
  "group_invitation",
  "group_request_accepted",
  "sign_up_open",
  "sign_up_reminder",
  "sign_up_result",
  "spot_offer",
  "spot_filled",
  "not_enough_players",
  "match_found",
  "court_booking_made",
  "court_booking_moved",
  "court_booking_cancelled",
  "court_booking_reminder",
  "court_free",
  "payment_request",
  "payment_reminder",
  "chat_message",
] as const satisfies readonly NotificationType[];

export type ShownType = (typeof SHOWN_TYPES)[number];

/** What an open page hears from the service worker, to open a sheet (service-worker.ts). */
export const OPEN_SHEET_MESSAGE = "courtal:open-sheet";

/** What the browser and the server say about push here. */
export type PushFacts = {
  /** The browser has service workers, the Push API and notifications. */
  supported: boolean;
  /** An iPhone or iPad. */
  iOS: boolean;
  /** Opened from the Home Screen, not in a browser tab. */
  standalone: boolean;
  /** The server sends push: it gave its public key. */
  serverKey: boolean;
  /** What the person told the browser about notifications from this site. */
  permission: "default" | "granted" | "denied";
  /** This browser is signed up for push. */
  subscribed: boolean;
};

/**
 * Where push stands in this browser:
 * - `home-screen`: an iPhone in a browser tab, where push only works once the site is on the Home Screen;
 * - `unsupported`: the browser cannot do push;
 * - `unavailable`: the server does not send push;
 * - `blocked`: the person told the browser no, and only the browser's settings undo that;
 * - `on` and `off`: it works, and is on or off here.
 */
export type PushState = "home-screen" | "unsupported" | "unavailable" | "blocked" | "on" | "off";

export function pushState(facts: PushFacts): PushState {
  if (!facts.supported) return facts.iOS && !facts.standalone ? "home-screen" : "unsupported";
  if (!facts.serverKey) return "unavailable";
  if (facts.permission === "denied") return "blocked";
  return facts.permission === "granted" && facts.subscribed ? "on" : "off";
}

/**
 * Whether to ask "Get told when...?" at a useful moment: only when a tap on its button can turn push on.
 * Not when push is on, blocked or impossible here, and not when the person said "Not now" or turned push
 * off themselves in this browser: they know where the switch is.
 */
export function worthAsking(facts: PushFacts, saidNo: boolean): boolean {
  return pushState(facts) === "off" && !saidNo;
}

/** An iPhone or iPad. An iPad says it is a Mac, but has a touch screen. */
export function isIOS(userAgent: string, platform: string, maxTouchPoints: number): boolean {
  return /iPad|iPhone|iPod/.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1);
}

/** The server's public key as the bytes `pushManager.subscribe` takes. The key is base64url. */
export function keyBytes(publicKey: string): Uint8Array<ArrayBuffer> {
  const base64 = publicKey.replace(/-/g, "+").replace(/_/g, "/");
  const text = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  const bytes = new Uint8Array(new ArrayBuffer(text.length));
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i);
  return bytes;
}

/** The settings with one type's email or push changed. */
export function withSetting(
  settings: NotificationSettings,
  type: NotificationType,
  channel: "email" | "push",
  on: boolean,
): NotificationSettings {
  return {
    ...settings,
    items: settings.items.map((item) => (item.type === type ? { ...item, [channel]: on } : item)),
  };
}
