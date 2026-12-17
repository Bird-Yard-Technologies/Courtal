"use client";

import { BellButton } from "@/components/chrome";
import { openSheet } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";

import { bellLabel } from "./list";
import { useNotificationList } from "./list-store";
import { NOTIFICATION_LIST_SHEET } from "./NotificationListSheet";

/** The bell on Home, next to the chat button (decision D29, Q4): opens your notifications and counts the new ones. */
export function NotificationBell() {
  const t = useMessages().notifications;
  const language = useLanguage();
  const { unreadCount } = useNotificationList();
  return (
    <BellButton
      label={bellLabel(unreadCount, t, language)}
      unread={unreadCount}
      onClick={() => openSheet(NOTIFICATION_LIST_SHEET)}
    />
  );
}
