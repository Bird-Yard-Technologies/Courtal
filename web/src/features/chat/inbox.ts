import type { components } from "@/lib/api/schema";
import { format, type Messages } from "@/i18n/messages";
import { bucharestDate, nextDay, shortDate } from "@/lib/dates";
import type { Language } from "@/lib/language";

import { compareMessages, systemText, type ChatMessage } from "./messages";

export type ChatSummary = components["schemas"]["ChatSummary"];

/** The chats of the Chats inbox, latest activity first, and how many have something unread. */
export type Inbox = { chats: ChatSummary[]; unreadCount: number };

/** The count follows a chat that changed between read and unread. */
function replaced(inbox: Inbox, before: ChatSummary, after: ChatSummary, toTop = false): Inbox {
  const others = inbox.chats.filter((chat) => chat !== before);
  const chats = toTop ? [after, ...others] : inbox.chats.map((chat) => (chat === before ? after : chat));
  const unreadCount = Math.max(0, inbox.unreadCount + Number(after.unread) - Number(before.unread));
  return { chats, unreadCount };
}

/**
 * A message arrived over the live connection: its chat moves to the top with the message as its last line.
 * It becomes unread unless the message is yours, or you have the chat open (`reading`). A message the row
 * already shows, or an older one, changes nothing.
 */
export function received(
  inbox: Inbox,
  message: ChatMessage,
  myId: string | undefined,
  reading: boolean,
): Inbox {
  const chat = inbox.chats.find((c) => c.id === message.chatId);
  if (!chat) return inbox;
  if (chat.lastMessage && compareMessages(message, chat.lastMessage) <= 0) return inbox;
  const mine = !!myId && message.sender?.userId === myId;
  const unread = reading ? false : chat.unread || !mine;
  return replaced(inbox, chat, { ...chat, lastMessage: message, unread }, true);
}

/** The chats that `isRead` picks lose their green dot: the one you have open, or just closed. */
export function markedRead(inbox: Inbox, isRead: (chat: ChatSummary) => boolean): Inbox {
  let next = inbox;
  for (const chat of inbox.chats) {
    if (chat.unread && isRead(chat)) next = replaced(next, chat, { ...chat, unread: false });
  }
  return next;
}

/** The chat closed (the live `closed` event): it stays in the inbox and can still be read. */
export function closed(inbox: Inbox, chatId: string): Inbox {
  const chat = inbox.chats.find((c) => c.id === chatId);
  return chat && !chat.readOnly ? replaced(inbox, chat, { ...chat, readOnly: true }) : inbox;
}

/**
 * The second line of a row: "Mara: Ajung la 18:20.", "You: ..." for your own, or the system message's
 * text. The first message of a chat reads differently for the organiser, and the inbox is not told who
 * organises: until that is known (`organiser` undefined) the line stays empty.
 */
export function lastLine(
  chat: ChatSummary,
  myId: string | undefined,
  organiser: boolean | undefined,
  t: Messages["chat"],
): string {
  const message = chat.lastMessage;
  if (!message) return "";
  if (message.kind === "system") {
    if (message.systemKey === "chat_opened" && organiser === undefined) return "";
    return systemText(message.systemKey, organiser ?? false, t, message.about) ?? "";
  }
  const mine = !!myId && message.sender?.userId === myId;
  const name = mine ? t.you : (message.sender?.firstName ?? "");
  return format(t.said, { name, text: message.text ?? "" });
}

/** The day on a row: "Today", "Tomorrow" or "Sat 5 Dec". Empty while the game has no time yet. */
export function dayLabel(
  startsAt: string | null,
  today: string,
  t: Messages["chat"],
  language: Language,
): string {
  if (!startsAt) return "";
  const date = bucharestDate(startsAt);
  if (date === today) return t.today;
  if (date === nextDay(today)) return t.tomorrow;
  return shortDate(date, language);
}

export type InboxRow = {
  id: string;
  gameId: string;
  title: string;
  sportId: string;
  when: string;
  last: string;
  unread: boolean;
  /** The chat has closed: its row is greyed. It can still be opened and read. */
  closed: boolean;
};

export function inboxRows(
  chats: readonly ChatSummary[],
  context: {
    myId: string | undefined;
    /** Whether you organise the game, by chat id, for the chats where that is known. */
    organiser: Readonly<Record<string, boolean>>;
    today: string;
    t: Messages["chat"];
    language: Language;
  },
): InboxRow[] {
  const { myId, organiser, today, t, language } = context;
  return chats.map((chat) => ({
    id: chat.id,
    gameId: chat.gameId,
    title: chat.title,
    sportId: chat.sportId,
    when: dayLabel(chat.startsAt, today, t, language),
    last: lastLine(chat, myId, organiser[chat.id], t),
    unread: chat.unread,
    closed: chat.readOnly,
  }));
}

/**
 * The inbox in two parts: the chats you can still write in, then the ones that have closed, which go under
 * "Past chats". Each part keeps the API's order, latest activity first.
 */
export function groupRows(rows: readonly InboxRow[]): { current: InboxRow[]; past: InboxRow[] } {
  return { current: rows.filter((row) => !row.closed), past: rows.filter((row) => row.closed) };
}

/**
 * The chat button's name for screen readers: "Chats", or "Chats, 2 unread". Romanian has three forms:
 * "1 necitit", "2 necitite", "20 de necitite".
 */
export function chatsLabel(unread: number, t: Messages["chat"], language: Language): string {
  if (unread <= 0) return t.inbox;
  const form = new Intl.PluralRules(language).select(unread);
  const text = form === "one" ? t.unreadOne : form === "few" ? t.unreadFew : t.unreadOther;
  return format(text, { n: unread });
}
