import { openSheet } from "@/components/sheet";

/** The sheet's name in the URL: `?sheet=chat:{gameId}`. */
export const CHAT_SHEET = "chat";

/**
 * Opens a game's group chat on top of whatever is open, so closing it goes back there: the game sheet,
 * the organiser sheet, the Share sheet or the Chats inbox.
 */
export function openChat(gameId: string) {
  openSheet(`${CHAT_SHEET}:${gameId}`);
}
