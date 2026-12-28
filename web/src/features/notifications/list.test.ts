import { describe, expect, it } from "vitest";

import { messagesFor } from "@/i18n/messages";

import { bellLabel, sheetOf, whenOf, withPage, type AppNotification } from "./list";

const GAME = "9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c";
const GROUP = "2b4d6f8a-0c1e-4a3b-9d5f-7e9a1c3b5d7f";

describe("sheetOf", () => {
  it("opens what a tap on the push opens: the game, its chat or the group", () => {
    expect(sheetOf({ type: "join_request", gameId: GAME, groupId: null })).toBe(`game:${GAME}`);
    expect(sheetOf({ type: "chat_message", gameId: GAME, groupId: null })).toBe(`chat:${GAME}`);
    expect(sheetOf({ type: "group_invitation", gameId: null, groupId: GROUP })).toBe(`group:${GROUP}`);
    // A group's game opens the game.
    expect(sheetOf({ type: "sign_up_open", gameId: GAME, groupId: GROUP })).toBe(`game:${GAME}`);
  });

  it("opens a court booking, or the game its court is for", () => {
    const court = { type: "court_booking_moved" as const, groupId: null, courtBookingId: GROUP };
    expect(sheetOf({ ...court, gameId: null })).toBe(`booking:${GROUP}`);
    expect(sheetOf({ ...court, gameId: GAME })).toBe(`game:${GAME}`);
  });

  it("opens the venue's times at an hour that became free (COURTAL-399)", () => {
    const free = { type: "court_free" as const, gameId: null, groupId: null };
    expect(sheetOf({ ...free, courtSheet: "enjoy:tennis:60:1798561800" })).toBe(
      "court:enjoy:tennis:60:1798561800",
    );
    expect(sheetOf({ ...free, courtSheet: null })).toBeNull();
  });

  it("opens nothing for a game that is no longer yours", () => {
    expect(sheetOf({ type: "removed_from_game", gameId: null, groupId: null })).toBeNull();
  });
});

describe("whenOf", () => {
  it("is the time today and the day before that, in Cluj's time", () => {
    expect(whenOf("2026-12-10T11:40:00Z", "2026-12-10", "en")).toBe("13:40");
    // 23:30 on the 9th in UTC is the 10th in Cluj.
    expect(whenOf("2026-12-09T23:30:00Z", "2026-12-10", "en")).toBe("01:30");
    expect(whenOf("2026-12-09T18:00:00Z", "2026-12-10", "en")).toBe("Wed 9 Dec");
  });
});

describe("bellLabel", () => {
  it("says how many are unread, in both languages", () => {
    const en = messagesFor("en").notifications;
    const ro = messagesFor("ro").notifications;
    expect(bellLabel(0, en, "en")).toBe("Notifications");
    expect(bellLabel(1, en, "en")).toBe("Notifications, 1 unread");
    expect(bellLabel(1, ro, "ro")).toBe("Notificări, 1 necitită");
    expect(bellLabel(3, ro, "ro")).toBe("Notificări, 3 necitite");
    expect(bellLabel(21, ro, "ro")).toBe("Notificări, 21 de necitite");
  });
});

describe("withPage", () => {
  it("keeps a notification that moved between the pages once", () => {
    const item = (id: string) => ({ id }) as AppNotification;
    expect(withPage([item("a"), item("b")], [item("b"), item("c")]).map((one) => one.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });
});
