import type { components } from "@/lib/api/schema";
import { format, type Messages } from "@/i18n/messages";
import { addDays, bucharestDate, longDate } from "@/lib/dates";
import type { Language } from "@/lib/language";

export type Chat = components["schemas"]["Chat"];
export type ChatMessage = components["schemas"]["ChatMessage"];

/** api/CHAT.md, "Missed messages and order": by `sentAt`, then `id`. Negative when `a` comes first. */
export function compareMessages(a: ChatMessage, b: ChatMessage): number {
  if (a.sentAt !== b.sentAt) return Date.parse(a.sentAt) - Date.parse(b.sentAt);
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Adds messages to the ones the chat has, oldest first. A message already there (the sender's own copy
 * pushed back over the live connection, or one loaded twice) is kept once. Returns the same list when
 * nothing is new, so React has nothing to redraw.
 */
export function mergeMessages(
  current: readonly ChatMessage[],
  incoming: readonly ChatMessage[],
): ChatMessage[] {
  const known = new Set(current.map((m) => m.id));
  const fresh = incoming.filter((m) => !known.has(m.id) && (known.add(m.id), true));
  if (!fresh.length) return current as ChatMessage[];
  return [...current, ...fresh].sort(compareMessages);
}

export type ChatRow =
  | { kind: "system"; id: string; text: string }
  | { kind: "mine"; id: string; text: string; sentAt: string }
  | { kind: "other"; id: string; name: string; text: string; sentAt: string };

/** A chat with the days between its messages: "Yesterday", then that day's. */
export type DayRow = { kind: "day"; id: string; text: string };

/** The text of each system message (the `ChatSystemKey` list in the API contract). */
export function systemText(
  key: ChatMessage["systemKey"],
  organiser: boolean,
  t: Messages["chat"],
  about?: ChatMessage["about"],
): string | null {
  switch (key) {
    case "chat_opened":
      return organiser ? t.openedOrganiser : t.openedPlayer;
    case "payment_requested":
      return t.paymentRequested;
    case "payment_reminder":
      return t.paymentReminder;
    // A player left or got a spot (COURTAL-176): who, by first name. Without a name the line is left out.
    case "player_left":
      return about?.firstName ? format(t.playerLeft, { name: about.firstName }) : null;
    case "player_joined":
      return about?.firstName ? format(t.playerJoined, { name: about.firstName }) : null;
    default:
      return null;
  }
}

/**
 * What each message shows: the system message in the middle, yours on the right, other people's on the left
 * with their first name. A system message the website does not know yet is left out.
 */
export function chatRows(
  messages: readonly ChatMessage[],
  myId: string | undefined,
  organiser: boolean,
  t: Messages["chat"],
): ChatRow[] {
  const rows: ChatRow[] = [];
  for (const m of messages) {
    if (m.kind === "system") {
      const text = systemText(m.systemKey, organiser, t, m.about);
      if (text) rows.push({ kind: "system", id: m.id, text });
    } else if (myId && m.sender?.userId === myId) {
      rows.push({ kind: "mine", id: m.id, text: m.text ?? "", sentAt: m.sentAt });
    } else {
      rows.push({
        kind: "other",
        id: m.id,
        name: m.sender?.firstName ?? "",
        text: m.text ?? "",
        sentAt: m.sentAt,
      });
    }
  }
  return rows;
}

/**
 * Puts the day before its first message, in Cluj's time: "Today", "Yesterday", "Sat 12 December". Lines from the
 * system have no time of their own and stay with the messages around them.
 */
export function withDays(
  rows: readonly ChatRow[],
  today: string,
  t: Messages["chat"],
  language: Language,
): (ChatRow | DayRow)[] {
  const out: (ChatRow | DayRow)[] = [];
  let day: string | null = null;
  for (const row of rows) {
    if (row.kind !== "system") {
      const its = bucharestDate(row.sentAt);
      if (its !== day) {
        const text =
          its === today ? t.today : its === addDays(today, -1) ? t.yesterday : longDate(its, language);
        out.push({ kind: "day", id: `day-${its}`, text });
        day = its;
      }
    }
    out.push(row);
  }
  return out;
}

/**
 * "9 players, until the game ends" while you can write; "9 players" once the chat has closed. Romanian has
 * three forms: "1 jucător", "9 jucători", "22 de jucători".
 */
export function chatSubtitle(
  playerCount: number,
  readOnly: boolean,
  t: Messages["chat"],
  language: Language,
): string {
  const form = new Intl.PluralRules(language).select(playerCount);
  const text = form === "one" ? t.playersOne : form === "few" ? t.playersFew : t.playersOther;
  const players = format(text, { n: playerCount });
  return readOnly ? players : format(t.untilGameEnds, { players });
}

/** The longest message the API takes (SendChatMessageRequest). */
export const MAX_MESSAGE_LENGTH = 1000;
