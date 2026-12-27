import { describe, expect, it } from "vitest";

import en from "@/i18n/en.json";
import ro from "@/i18n/ro.json";

import { chatRows, chatSubtitle, mergeMessages, withDays, type ChatMessage } from "./messages";

const ME = "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63";

const text = (
  id: string,
  sentAt: string,
  userId: string | null,
  firstName: string,
  body: string,
): ChatMessage => ({
  id,
  chatId: "c",
  kind: "text",
  systemKey: null,
  sender: { userId, firstName, initial: firstName[0], avatarUrl: null },
  text: body,
  sentAt,
});

const OPENED: ChatMessage = {
  id: "0",
  chatId: "c",
  kind: "system",
  systemKey: "chat_opened",
  sender: null,
  text: null,
  sentAt: "2026-12-08T09:00:00Z",
};

describe("mergeMessages", () => {
  it("orders by time, then id, and keeps each message once", () => {
    const a = text("a", "2026-12-10T15:00:00Z", "x", "Vlad", "Eu aduc mingea.");
    const b = text("b", "2026-12-10T15:05:00Z", "y", "Mara", "Ajung la 18:20.");
    const c = text("c", "2026-12-10T15:05:00Z", ME, "Iarina", "Bine.");
    expect(mergeMessages([b], [c, a, b, OPENED]).map((m) => m.id)).toEqual(["0", "a", "b", "c"]);
  });

  it("orders times written with and without milliseconds alike", () => {
    const a = text("z", "2026-12-10T15:00:00Z", "x", "Vlad", "1");
    const b = text("a", "2026-12-10T15:00:00.500Z", "x", "Vlad", "2");
    expect(mergeMessages([], [b, a]).map((m) => m.id)).toEqual(["z", "a"]);
  });

  it("returns the same list when nothing is new", () => {
    const list = [OPENED];
    expect(mergeMessages(list, [OPENED])).toBe(list);
  });
});

describe("chatRows", () => {
  const messages = [
    OPENED,
    text("a", "2026-12-10T15:00:00Z", "x", "Vlad", "Eu aduc mingea."),
    text("b", "2026-12-10T15:01:00Z", ME, "Iarina", "Bine."),
    text("c", "2026-12-10T15:02:00Z", null, "Dan", "Cont șters"),
    { ...OPENED, id: "d", systemKey: "something_new" as "chat_opened" },
  ];

  it("puts yours on the right, others' with their name, and the system message in the organiser's words", () => {
    expect(chatRows(messages, ME, true, en.chat)).toEqual([
      { kind: "system", id: "0", text: "Group chat for your game. It closes when the game ends." },
      { kind: "other", id: "a", name: "Vlad", text: "Eu aduc mingea.", sentAt: "2026-12-10T15:00:00Z" },
      { kind: "mine", id: "b", text: "Bine.", sentAt: "2026-12-10T15:01:00Z" },
      { kind: "other", id: "c", name: "Dan", text: "Cont șters", sentAt: "2026-12-10T15:02:00Z" },
    ]);
  });

  it("shows the payment system messages, in both languages", () => {
    const payments = (["payment_requested", "payment_reminder"] as const).map((systemKey, i) => ({
      ...OPENED,
      id: `p${i}`,
      systemKey,
    }));
    expect(chatRows(payments, ME, false, en.chat).map((r) => r.text)).toEqual([
      "Payment requests sent.",
      "Payment reminder sent to who has not paid.",
    ]);
    expect(chatRows(payments, ME, true, ro.chat).map((r) => r.text)).toEqual([
      "Cererile de plată au fost trimise.",
      "Reamintire de plată trimisă celor care nu au plătit.",
    ]);
  });

  it("says who left and who joined, in both languages (COURTAL-176)", () => {
    const vlad = {
      userId: "7d8e9f0a-1b2c-4d3e-8f4a-5b6c7d8e9f0a",
      firstName: "Vlad",
      initial: "V",
      avatarUrl: null,
    };
    const comings = (["player_left", "player_joined"] as const).map((systemKey, i) => ({
      ...OPENED,
      id: `j${i}`,
      systemKey,
      about: vlad,
    }));
    expect(chatRows(comings, ME, false, en.chat).map((r) => r.text)).toEqual(["Vlad left", "Vlad joined"]);
    expect(chatRows(comings, ME, true, ro.chat).map((r) => r.text)).toEqual([
      "Vlad a plecat",
      "Vlad a intrat",
    ]);
  });

  it("leaves out a left or joined message with no name, and a key it does not know", () => {
    const nameless = { ...OPENED, id: "n", systemKey: "player_left" as const };
    const unknown = { ...OPENED, id: "u", systemKey: "something_new" as unknown as typeof OPENED.systemKey };
    expect(chatRows([nameless, unknown], ME, false, en.chat)).toEqual([]);
  });

  it("tells a player they joined", () => {
    expect(chatRows([OPENED], ME, false, en.chat)[0]).toMatchObject({
      text: "You joined the group chat. It closes when the game ends.",
    });
  });

  it("shows nothing as yours before it knows who you are", () => {
    expect(chatRows(messages, undefined, true, en.chat).some((r) => r.kind === "mine")).toBe(false);
  });
});

describe("withDays", () => {
  it("puts the day before its first message, in Cluj's time", () => {
    const rows = chatRows(
      [
        OPENED,
        text("a", "2026-12-08T15:00:00Z", "x", "Vlad", "1"),
        // Half past midnight in Cluj, still the day before in UTC.
        text("b", "2026-12-08T22:30:00Z", ME, "Iarina", "2"),
        text("c", "2026-12-09T10:00:00Z", "x", "Vlad", "3"),
        text("d", "2026-12-10T07:00:00Z", "x", "Vlad", "4"),
      ],
      ME,
      false,
      en.chat,
    );
    const days = (language: "en" | "ro") =>
      withDays(rows, "2026-12-10", (language === "ro" ? ro : en).chat, language).map((r) =>
        r.kind === "day" ? r.text : r.id,
      );
    expect(days("en").slice(2)).toEqual(["a", "Yesterday", "b", "c", "Today", "d"]);
    expect(days("en")[1]).toContain("8");
    expect(days("ro").slice(3)).toEqual(["Ieri", "b", "c", "Azi", "d"]);
  });
});

describe("chatSubtitle", () => {
  it("says how many play and until when", () => {
    expect(chatSubtitle(3, false, en.chat, "en")).toBe("3 players, until the game ends");
    expect(chatSubtitle(1, false, en.chat, "en")).toBe("1 player, until the game ends");
    expect(chatSubtitle(9, true, en.chat, "en")).toBe("9 players");
  });

  it("uses the three Romanian forms", () => {
    expect(chatSubtitle(1, true, ro.chat, "ro")).toBe("1 jucător");
    expect(chatSubtitle(9, true, ro.chat, "ro")).toBe("9 jucători");
    expect(chatSubtitle(22, false, ro.chat, "ro")).toBe("22 de jucători, până se termină meciul");
  });
});
