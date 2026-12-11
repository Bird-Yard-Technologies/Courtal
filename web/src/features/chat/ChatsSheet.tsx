"use client";

import Image from "next/image";
import { useEffect } from "react";

import { SPORT_IMAGES, type SportId } from "@/components/cards";
import { Sheet } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { useToday } from "@/lib/use-today";

import { groupRows, inboxRows, type InboxRow } from "./inbox";
import { refreshInbox, useInbox } from "./inbox-store";
import styles from "./inbox.module.css";
import { CHATS_SHEET, openChat } from "./open-chat";

/**
 * The Chats inbox (screenshot 18-chats), opened from the chat button on Home: one row per game chat, the
 * latest first, with a green dot on the ones with something new. The chats that have closed stay for as
 * long as the API returns them, greyed, under their own title, "Past chats". A row opens its chat on top,
 * so closing the chat comes back here.
 */
export function ChatsSheet() {
  const messages = useMessages();
  return (
    <Sheet name={CHATS_SHEET} title={messages.chat.inbox} closeLabel={messages.sheet.close} height={72}>
      {/* Drawn only while the sheet is open, so the chats are followed only then, or while Home shows. */}
      {() => <Inbox />}
    </Sheet>
  );
}

function Inbox() {
  const t = useMessages().chat;
  const language = useLanguage();
  const inbox = useInbox();
  const today = useToday() ?? "";

  // Opened: the list may be minutes old on a phone that slept.
  useEffect(() => {
    void refreshInbox();
  }, []);

  const rows = inboxRows(inbox.chats, {
    myId: inbox.myId,
    organiser: inbox.organiser,
    today,
    t,
    language,
  });

  const { current, past } = groupRows(rows);

  return (
    <div aria-busy={inbox.status === "loading"}>
      <p className={styles.note}>{t.inboxNote}</p>
      {inbox.status === "failed" ? <p className={styles.empty}>{t.inboxFailed}</p> : null}
      {inbox.status === "ready" && rows.length === 0 ? <p className={styles.empty}>{t.inboxEmpty}</p> : null}
      {current.length > 0 ? <Rows rows={current} label={t.inbox} /> : null}
      {past.length > 0 ? (
        <>
          {/* Titled like the sheet itself, one level down. */}
          <h3 className={`text-sheet-title ${styles.pastTitle}`}>{t.pastChats}</h3>
          <Rows rows={past} label={t.pastChats} />
        </>
      ) : null}
    </div>
  );
}

function Rows({ rows, label }: { rows: InboxRow[]; label: string }) {
  const t = useMessages().chat;
  return (
    <ul className={styles.list} aria-label={label}>
      {rows.map((row) => {
        const image = SPORT_IMAGES[row.sportId as SportId];
        return (
          <li key={row.id}>
            <button
              type="button"
              className={styles.row}
              data-closed={row.closed || undefined}
              onClick={() => openChat(row.gameId)}
            >
              {image ? (
                <Image className={styles.image} src={image} alt="" sizes="52px" />
              ) : (
                <span className={styles.image} />
              )}
              <span className={styles.text}>
                <span className={styles.top}>
                  <span className={styles.title}>{row.title}</span>
                  {row.closed ? <span className={styles.srOnly}>{t.closedChat}</span> : null}
                  <span className={styles.when}>{row.when}</span>
                </span>
                <span className={styles.bottom}>
                  <span className={styles.last}>{row.last}</span>
                  {row.unread ? (
                    <span className={styles.dot}>
                      <span className={styles.srOnly}>{t.unread}</span>
                    </span>
                  ) : null}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
