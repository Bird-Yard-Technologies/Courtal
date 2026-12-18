"use client";

import { useEffect, useState } from "react";

import { showToast } from "@/components/chrome";
import { Button } from "@/components/controls";
import { openSheet, Sheet } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { useToday } from "@/lib/use-today";

import { sheetOf, whenOf, type AppNotification } from "./list";
import {
  listClosed,
  markAllRead,
  moreNotifications,
  reloadNotifications,
  useNotificationList,
} from "./list-store";
import styles from "./notifications.module.css";
import { NOTIFICATIONS_SHEET } from "./NotificationsSheet";

/** Your notifications in the URL: `?sheet=notification-list`. The settings are `?sheet=notifications`. */
export const NOTIFICATION_LIST_SHEET = "notification-list";

/**
 * Your notifications (COURTAL-198), opened from the bell on Home: the latest first, with a green dot on the
 * new ones. Opening the list marks them read. A tap opens what the notification is about on top, so closing
 * that comes back here.
 */
export function NotificationListSheet() {
  const messages = useMessages();
  return (
    <Sheet
      name={NOTIFICATION_LIST_SHEET}
      title={messages.notifications.listTitle}
      closeLabel={messages.sheet.close}
      height={72}
    >
      {/* Drawn only while the sheet is open, so opening it is what reads the list. */}
      {() => <List />}
    </Sheet>
  );
}

function List() {
  const t = useMessages().notifications;
  const { status, items, nextCursor } = useNotificationList();
  const [busy, setBusy] = useState(false);

  // Opened: the list may be minutes old, so it is loaded again first, and then everything in it is read.
  const load = () => reloadNotifications().then(markAllRead);
  useEffect(() => {
    void load();
    return listClosed;
  }, []);

  async function more() {
    if (busy) return;
    setBusy(true);
    if (!(await moreNotifications())) showToast(t.listFailed);
    setBusy(false);
  }

  return (
    <div aria-busy={status === "loading" || undefined}>
      {status === "failed" ? (
        <>
          <p className={styles.listNote}>{t.listFailed}</p>
          <Button size="medium" className={styles.retry} onClick={() => void load()}>
            {t.tryAgain}
          </Button>
        </>
      ) : null}
      {status === "ready" && items.length === 0 ? (
        <>
          <p className={styles.listNote}>{t.listEmpty}</p>
          <Button size="medium" className={styles.retry} onClick={() => openSheet(NOTIFICATIONS_SHEET)}>
            {t.settings}
          </Button>
        </>
      ) : null}
      {items.length ? (
        <ul className={styles.list} aria-label={t.listTitle}>
          {items.map((item) => (
            <li key={item.id}>
              <Row item={item} />
            </li>
          ))}
        </ul>
      ) : null}
      {nextCursor ? (
        <Button
          variant="white"
          fullWidth
          className={styles.more}
          disabled={busy}
          aria-busy={busy || undefined}
          onClick={() => void more()}
        >
          {t.listMore}
        </Button>
      ) : null}
    </div>
  );
}

function Row({ item }: { item: AppNotification }) {
  const t = useMessages().notifications;
  const language = useLanguage();
  const today = useToday();
  // What was new when the list opened stays marked while it is open.
  const [isNew, setIsNew] = useState(!item.read);
  if (!item.read && !isNew) setIsNew(true);
  const sheet = sheetOf(item);
  const content = (
    <>
      <span className={styles.itemText}>
        <span className={styles.itemTitle}>{item.text}</span>
        <span className={styles.itemWhen}>{today ? whenOf(item.updatedAt, today, language) : ""}</span>
      </span>
      {isNew ? (
        <span className={styles.itemDot}>
          <span className={styles.srOnly}>{t.listNew}</span>
        </span>
      ) : null}
    </>
  );
  // Nothing to open, such as a game you were removed from.
  if (!sheet) return <div className={styles.item}>{content}</div>;
  return (
    <button type="button" className={styles.item} onClick={() => openSheet(sheet)}>
      {content}
    </button>
  );
}
