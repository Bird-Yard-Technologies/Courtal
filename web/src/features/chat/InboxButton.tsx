"use client";

import { ChatButton } from "@/components/chrome";
import { useLanguage, useMessages } from "@/i18n/client";

import { chatsLabel } from "./inbox";
import { useInbox } from "./inbox-store";
import { openChats } from "./open-chat";

/**
 * The chat button on Home: opens the Chats inbox, and its badge counts the chats with something new. The
 * count stays current while Home shows (see inbox-store.ts).
 */
export function InboxButton() {
  const t = useMessages().chat;
  const language = useLanguage();
  const { unreadCount } = useInbox();
  return <ChatButton label={chatsLabel(unreadCount, t, language)} unread={unreadCount} onClick={openChats} />;
}
