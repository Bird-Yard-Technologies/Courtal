import en from "@/i18n/en.json";
import ro from "@/i18n/ro.json";
import { describe, expect, it } from "vitest";

import {
  isIOS,
  keyBytes,
  pushState,
  SHOWN_TYPES,
  withSetting,
  worthAsking,
  type NotificationSettings,
  type PushFacts,
} from "./push-support";

const facts = (changes: Partial<PushFacts> = {}): PushFacts => ({
  supported: true,
  iOS: false,
  standalone: false,
  serverKey: true,
  permission: "default",
  subscribed: false,
  ...changes,
});

describe("pushState", () => {
  it("is off until the person turned it on here", () => {
    expect(pushState(facts())).toBe("off");
    // Allowed in the browser, but this browser is not signed up (turned off, or signed out since).
    expect(pushState(facts({ permission: "granted" }))).toBe("off");
  });

  it("is on when the browser allows it and is signed up", () => {
    expect(pushState(facts({ permission: "granted", subscribed: true }))).toBe("on");
  });

  it("is blocked when the person told the browser no", () => {
    expect(pushState(facts({ permission: "denied" }))).toBe("blocked");
    expect(pushState(facts({ permission: "denied", subscribed: true }))).toBe("blocked");
  });

  it("points an iPhone in a browser tab to the Home Screen", () => {
    expect(pushState(facts({ supported: false, iOS: true }))).toBe("home-screen");
  });

  it("works on an iPhone once the site is opened from the Home Screen", () => {
    expect(pushState(facts({ iOS: true, standalone: true }))).toBe("off");
    // An old iPhone has no push even from the Home Screen: no hint that would not help.
    expect(pushState(facts({ supported: false, iOS: true, standalone: true }))).toBe("unsupported");
  });

  it("says so when the browser or the server cannot do push", () => {
    expect(pushState(facts({ supported: false }))).toBe("unsupported");
    expect(pushState(facts({ serverKey: false }))).toBe("unavailable");
    expect(pushState(facts({ serverKey: false, permission: "granted", subscribed: true }))).toBe(
      "unavailable",
    );
  });
});

describe("worthAsking", () => {
  it("asks when a tap can turn push on", () => {
    expect(worthAsking(facts(), false)).toBe(true);
    // Signed out and in again: the browser still allows it, so a tap turns it back on.
    expect(worthAsking(facts({ permission: "granted" }), false)).toBe(true);
  });

  it("does not ask after Not now, or after turning push off by hand", () => {
    expect(worthAsking(facts(), true)).toBe(false);
  });

  it("does not ask when push is on, blocked or impossible", () => {
    expect(worthAsking(facts({ permission: "granted", subscribed: true }), false)).toBe(false);
    expect(worthAsking(facts({ permission: "denied" }), false)).toBe(false);
    expect(worthAsking(facts({ supported: false, iOS: true }), false)).toBe(false);
    expect(worthAsking(facts({ supported: false }), false)).toBe(false);
    expect(worthAsking(facts({ serverKey: false }), false)).toBe(false);
  });
});

describe("isIOS", () => {
  it("knows an iPhone and an iPad, also an iPad that says it is a Mac", () => {
    expect(isIOS("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", "iPhone", 5)).toBe(true);
    expect(isIOS("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)", "iPad", 5)).toBe(true);
    expect(isIOS("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "MacIntel", 5)).toBe(true);
  });

  it("does not take a Mac or an Android phone for one", () => {
    expect(isIOS("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "MacIntel", 0)).toBe(false);
    expect(isIOS("Mozilla/5.0 (Linux; Android 15; Pixel 9)", "Linux armv81", 5)).toBe(false);
  });
});

describe("keyBytes", () => {
  it("reads a base64url key, with or without padding", () => {
    expect(Array.from(keyBytes("AQID"))).toEqual([1, 2, 3]);
    expect(Array.from(keyBytes("-_8"))).toEqual([251, 255]);
    expect(Array.from(keyBytes("-_8="))).toEqual([251, 255]);
  });

  it("gives the 65 bytes of a real public key", () => {
    const key = "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM";
    const bytes = keyBytes(key);
    expect(bytes).toHaveLength(65);
    expect(bytes[0]).toBe(4);
  });
});

describe("settings", () => {
  const settings: NotificationSettings = {
    pushPublicKey: "AQID",
    items: [
      { type: "join_request", email: true, push: true },
      { type: "chat_message", email: false, push: true },
    ],
  };

  it("changes one channel of one type and leaves the rest", () => {
    const changed = withSetting(settings, "chat_message", "push", false);
    expect(changed.items).toEqual([
      { type: "join_request", email: true, push: true },
      { type: "chat_message", email: false, push: false },
    ]);
    expect(changed.pushPublicKey).toBe("AQID");
    expect(settings.items[1].push).toBe(true);
  });

  it("lists every type of what the website has, in order (COURTAL-176, COURTAL-177)", () => {
    expect(SHOWN_TYPES).toEqual([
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
    ]);
  });

  it("has a label for each type, in both languages", () => {
    for (const type of SHOWN_TYPES) {
      expect(en.notifications.types[type], type).toBeTruthy();
      expect(ro.notifications.types[type], type).toBeTruthy();
    }
  });
});
