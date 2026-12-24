import { describe, expect, it } from "vitest";

import en from "@/i18n/en.json";
import ro from "@/i18n/ro.json";

import {
  chatsLabel,
  closed,
  dayLabel,
  groupRows,
  inboxRows,
  lastLine,
  markedRead,
  received,
  type ChatSummary,
  type Inbox,
} from "./inbox";
import type { ChatMessage } from "./messages";

const ME = "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63";
const MARA = "6c1d2e3f-4a5b-4c6d-9e7f-8091a2b3c4d5";

const text = (
  chatId: string,
  id: string,
  sentAt: string,
  userId: string,
  firstName: string,
  body: string,
): ChatMessage => ({
  id,
  chatId,
  kind: "text",
  systemKey: null,
  sender: { userId, firstName, initial: firstName[0], avatarUrl: null },
  text: body,
  sentAt,
});

const opened = (chatId: string): ChatMessage => ({
  id: `${chatId}-opened`,
  chatId,
  kind: "system",
  systemKey: "chat_opened",
  sender: null,
  text: null,
  sentAt: "2026-12-08T09:00:00Z",
});

const chat = (id: string, changes: Partial<ChatSummary> = {}): ChatSummary => ({
  id,
  gameId: `game-${id}`,
  title: "Football 6v6",
  sportId: "football",
  startsAt: "2026-12-12T17:00:00Z",
  lastMessage: opened(id),
  unread: false,
  readOnly: false,
  ...changes,
});

const inbox = (...chats: ChatSummary[]): Inbox => ({
  chats,
  unreadCount: chats.filter((c) => c.unread).length,
});

describe("a message arriving in the inbox", () => {
  const fromMara = text("b", "m1", "2026-12-10T15:05:00Z", MARA, "Mara", "Ajung la 18:20.");

  it("moves its chat to the top, shows the message and counts the chat as unread", () => {
    const next = received(inbox(chat("a"), chat("b")), fromMara, ME, false);
    expect(next.chats.map((c) => c.id)).toEqual(["b", "a"]);
    expect(next.chats[0]).toMatchObject({ lastMessage: fromMara, unread: true });
    expect(next.unreadCount).toBe(1);
  });

  it("counts a chat once, however many messages arrive", () => {
    const first = received(inbox(chat("a"), chat("b")), fromMara, ME, false);
    const again = text("b", "m2", "2026-12-10T15:06:00Z", MARA, "Mara", "Sau 18:30.");
    expect(received(first, again, ME, false).unreadCount).toBe(1);
  });

  it("counts a system message like any other: it also reminds the players", () => {
    const reminder: ChatMessage = {
      ...opened("b"),
      id: "s1",
      systemKey: "payment_reminder",
      sentAt: "2026-12-10T15:05:00Z",
    };
    const next = received(inbox(chat("a"), chat("b")), reminder, ME, false);
    expect(next.chats[0]).toMatchObject({ id: "b", lastMessage: reminder, unread: true });
    expect(next.unreadCount).toBe(1);
    expect(lastLine(next.chats[0], ME, undefined, en.chat)).toBe(
      "Payment reminder sent to who has not paid.",
    );
  });

  it("leaves the chat read when the message is yours", () => {
    const mine = text("b", "m1", "2026-12-10T15:05:00Z", ME, "Iarina", "Vin.");
    const next = received(inbox(chat("a"), chat("b")), mine, ME, false);
    expect(next.chats[0]).toMatchObject({ id: "b", lastMessage: mine, unread: false });
    expect(next.unreadCount).toBe(0);
  });

  it("keeps an unread chat unread after your own message from another device", () => {
    const mine = text("b", "m1", "2026-12-10T15:05:00Z", ME, "Iarina", "Vin.");
    const next = received(inbox(chat("b", { unread: true })), mine, ME, false);
    expect(next.chats[0].unread).toBe(true);
    expect(next.unreadCount).toBe(1);
  });

  it("is read at once in the chat you have open", () => {
    const next = received(inbox(chat("a"), chat("b")), fromMara, ME, true);
    expect(next.chats[0]).toMatchObject({ id: "b", lastMessage: fromMara, unread: false });
    expect(next.unreadCount).toBe(0);
  });

  it("changes nothing when the row already shows it, when it is older, or for a chat not in the list", () => {
    const start = inbox(chat("a"), chat("b", { lastMessage: fromMara }));
    expect(received(start, fromMara, ME, false)).toBe(start);
    const older = text("b", "m0", "2026-12-10T15:00:00Z", MARA, "Mara", "Salut");
    expect(received(start, older, ME, false)).toBe(start);
    expect(received(start, { ...fromMara, chatId: "z", id: "m9" }, ME, false)).toBe(start);
  });

  it("keeps the count the API gave for chats beyond the ones loaded", () => {
    const start: Inbox = { chats: [chat("a")], unreadCount: 4 };
    const next = received(start, { ...fromMara, chatId: "a" }, ME, false);
    expect(next.unreadCount).toBe(5);
    expect(markedRead(next, (c) => c.id === "a").unreadCount).toBe(4);
  });
});

describe("reading and closing", () => {
  it("takes the green dot off the chats that were read, and returns the same inbox when none was", () => {
    const start = inbox(chat("a", { unread: true }), chat("b", { unread: true }));
    const next = markedRead(start, (c) => c.gameId === "game-a");
    expect(next.chats.map((c) => c.unread)).toEqual([false, true]);
    expect(next.unreadCount).toBe(1);
    expect(markedRead(next, (c) => c.gameId === "game-a")).toBe(next);
  });

  it("never counts below zero", () => {
    const start: Inbox = { chats: [chat("a", { unread: true })], unreadCount: 0 };
    expect(markedRead(start, () => true).unreadCount).toBe(0);
  });

  it("marks a chat read-only when it closes, in its place", () => {
    const start = inbox(chat("a"), chat("b", { unread: true }));
    const next = closed(start, "b");
    expect(next.chats.map((c) => [c.id, c.readOnly])).toEqual([
      ["a", false],
      ["b", true],
    ]);
    expect(next.unreadCount).toBe(1);
    expect(closed(next, "b")).toBe(next);
    expect(closed(next, "z")).toBe(next);
  });
});

describe("a row of the inbox", () => {
  it("shows who wrote last, and You for your own message", () => {
    const fromMara = chat("a", {
      lastMessage: text("a", "m1", "2026-12-10T15:05:00Z", MARA, "Mara", "Ajung cu 5 minute mai târziu."),
    });
    expect(lastLine(fromMara, ME, undefined, en.chat)).toBe("Mara: Ajung cu 5 minute mai târziu.");
    const mine = chat("a", { lastMessage: text("a", "m2", "2026-12-10T15:06:00Z", ME, "Iarina", "Bine.") });
    expect(lastLine(mine, ME, undefined, en.chat)).toBe("You: Bine.");
    expect(lastLine(mine, ME, undefined, ro.chat)).toBe("Tu: Bine.");
    // Before the profile has loaded, nobody's message is yours.
    expect(lastLine(mine, undefined, undefined, en.chat)).toBe("Iarina: Bine.");
  });

  it("shows the first message of a new chat once it is known who organises", () => {
    expect(lastLine(chat("a"), ME, undefined, en.chat)).toBe("");
    expect(lastLine(chat("a"), ME, true, en.chat)).toBe(
      "Group chat for your game. It closes when the game ends.",
    );
    expect(lastLine(chat("a"), ME, false, en.chat)).toBe(
      "You joined the group chat. It closes when the game ends.",
    );
  });

  it("shows other system messages, and nothing for a chat without messages or a kind it does not know", () => {
    const paid: ChatMessage = { ...opened("a"), systemKey: "payment_requested" };
    expect(lastLine(chat("a", { lastMessage: paid }), ME, undefined, en.chat)).toBe("Payment requests sent.");
    expect(lastLine(chat("a", { lastMessage: null }), ME, true, en.chat)).toBe("");
    const unknown = { ...opened("a"), systemKey: "something_new" } as unknown as ChatMessage;
    expect(lastLine(chat("a", { lastMessage: unknown }), ME, true, en.chat)).toBe("");
  });

  it("names the day in Cluj: today, tomorrow, then the date", () => {
    const today = "2026-12-10";
    expect(dayLabel("2026-12-10T17:00:00Z", today, en.chat, "en")).toBe("Today");
    expect(dayLabel("2026-12-11T17:00:00Z", today, en.chat, "en")).toBe("Tomorrow");
    expect(dayLabel("2026-12-12T17:00:00Z", today, en.chat, "en")).toBe("Sat 12 Dec");
    expect(dayLabel("2026-12-12T17:00:00Z", today, ro.chat, "ro")).toBe("Sâm 12 dec");
    // 23:30 in Cluj on the 10th is still the 10th there, though the 11th has not started in UTC either way.
    expect(dayLabel("2026-12-10T21:30:00Z", today, en.chat, "en")).toBe("Today");
    expect(dayLabel("2026-12-10T22:30:00Z", today, en.chat, "en")).toBe("Tomorrow");
    // A game that has passed keeps its date.
    expect(dayLabel("2026-12-04T17:00:00Z", today, en.chat, "en")).toBe("Fri 4 Dec");
    // Find one later: no time yet.
    expect(dayLabel(null, today, en.chat, "en")).toBe("");
  });

  it("puts a row together", () => {
    const rows = inboxRows(
      [
        chat("a", {
          title: "Tennis doubles",
          sportId: "tennis",
          startsAt: "2026-12-11T16:00:00Z",
          unread: true,
          lastMessage: text("a", "m1", "2026-12-10T15:05:00Z", MARA, "Mara", "Am mingi noi."),
        }),
        chat("b"),
      ],
      { myId: ME, organiser: { b: true }, today: "2026-12-10", t: en.chat, language: "en" },
    );
    expect(rows).toEqual([
      {
        id: "a",
        gameId: "game-a",
        title: "Tennis doubles",
        sportId: "tennis",
        when: "Tomorrow",
        last: "Mara: Am mingi noi.",
        unread: true,
        closed: false,
      },
      {
        id: "b",
        gameId: "game-b",
        title: "Football 6v6",
        sportId: "football",
        when: "Sat 12 Dec",
        last: "Group chat for your game. It closes when the game ends.",
        unread: false,
        closed: false,
      },
    ]);
  });

  it("marks the row of a chat that has closed", () => {
    const context = { myId: ME, organiser: {}, today: "2026-12-10", t: en.chat, language: "en" as const };
    const rows = inboxRows([chat("a"), chat("b", { readOnly: true })], context);
    expect(rows.map((row) => row.closed)).toEqual([false, true]);
  });

  it("puts the chats that have closed after the others, each part in the order the API gave", () => {
    const context = { myId: ME, organiser: {}, today: "2026-12-10", t: en.chat, language: "en" as const };
    const rows = inboxRows(
      [chat("a", { readOnly: true }), chat("b"), chat("c", { readOnly: true }), chat("d")],
      context,
    );
    const { current, past } = groupRows(rows);
    expect(current.map((row) => row.id)).toEqual(["b", "d"]);
    expect(past.map((row) => row.id)).toEqual(["a", "c"]);
    expect(groupRows([])).toEqual({ current: [], past: [] });
  });
});

describe("the chat button's name", () => {
  it("says how many chats are unread", () => {
    expect(chatsLabel(0, en.chat, "en")).toBe("Chats");
    expect(chatsLabel(1, en.chat, "en")).toBe("Chats, 1 unread");
    expect(chatsLabel(2, en.chat, "en")).toBe("Chats, 2 unread");
  });

  it("uses the three Romanian forms", () => {
    expect(chatsLabel(0, ro.chat, "ro")).toBe("Chaturi");
    expect(chatsLabel(1, ro.chat, "ro")).toBe("Chaturi, 1 necitit");
    expect(chatsLabel(3, ro.chat, "ro")).toBe("Chaturi, 3 necitite");
    expect(chatsLabel(20, ro.chat, "ro")).toBe("Chaturi, 20 de necitite");
  });
});
