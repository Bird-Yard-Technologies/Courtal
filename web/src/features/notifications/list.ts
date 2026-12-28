import { plural } from "@/features/games/card";
import type { Messages } from "@/i18n/messages";
import type { components } from "@/lib/api/schema";
import { bucharestDate, bucharestTime, shortDate } from "@/lib/dates";
import type { Language } from "@/lib/language";

export type AppNotification = components["schemas"]["Notification"];

/**
 * The sheet a notification opens, as a tap on its push does (`sheetFor` in service-worker.ts): the chat for a
 * chat message, otherwise the game, my court booking, a freed hour at a venue, or the group for the group types. Null for one with nothing to open, such
 * as being removed from a game.
 */
export function sheetOf(
  notification: Pick<AppNotification, "type" | "gameId" | "groupId"> &
    Partial<Pick<AppNotification, "courtBookingId" | "courtSheet">>,
): string | null {
  if (notification.gameId) {
    return `${notification.type === "chat_message" ? "chat" : "game"}:${notification.gameId}`;
  }
  if (notification.courtBookingId) return `booking:${notification.courtBookingId}`;
  if (notification.courtSheet) return `court:${notification.courtSheet}`;
  return notification.groupId ? `group:${notification.groupId}` : null;
}

/** When it happened, in Cluj's time: "15:40" today, "Sat 5 Dec" before that. */
export function whenOf(timestamp: string, today: string, language: Language): string {
  const date = bucharestDate(timestamp);
  return date === today ? bucharestTime(timestamp) : shortDate(date, language);
}

/** The bell's name, with the unread count: "Notifications, 3 unread". */
export function bellLabel(unread: number, t: Messages["notifications"], language: Language): string {
  if (unread <= 0) return t.listTitle;
  return plural(unread, { one: t.listUnreadOne, other: t.listUnreadOther, many: t.listUnreadMany }, language);
}

/** The next page after the ones there; one that is already there, moved by something newer, stays once. */
export function withPage(
  items: readonly AppNotification[],
  page: readonly AppNotification[],
): AppNotification[] {
  const known = new Set(items.map((item) => item.id));
  return [...items, ...page.filter((item) => !known.has(item.id))];
}
