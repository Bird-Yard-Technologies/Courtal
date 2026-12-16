"use client";

import { useEffect, useState } from "react";

import { Avatar } from "@/components/cards";
import { showToast } from "@/components/chrome";
import { Sheet, useSheetStack, parseEntry } from "@/components/sheet";
import { format } from "@/i18n";
import { useMessages } from "@/i18n/client";

import { loadBlocks, setBlocked, type BlockedPlayer } from "./safety-api";
import styles from "./safety.module.css";

/** The sheet's name in the URL: `?sheet=blocked`. */
export const BLOCKED_SHEET = "blocked";

/**
 * "Blocked people" from Profile's settings (COURTAL-171): the players you blocked, by first name only,
 * newest first, each with Unblock. Unblocking shows again everything blocking hid.
 */
export function BlockedSheet() {
  const messages = useMessages();
  const t = messages.safety;
  const open = useSheetStack().some((entry) => parseEntry(entry).name === BLOCKED_SHEET);
  const [list, setList] = useState<{ items: BlockedPlayer[]; nextCursor: string | null } | null>();
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let current = true;
    void loadBlocks().then((page) => {
      if (current) setList(page);
    });
    return () => {
      current = false;
    };
  }, [open]);

  async function more() {
    if (!list?.nextCursor) return;
    const page = await loadBlocks(list.nextCursor);
    if (page) setList({ items: [...list.items, ...page.items], nextCursor: page.nextCursor });
    else showToast(t.blockedFailed);
  }

  async function unblock(player: BlockedPlayer) {
    if (busy) return;
    setBusy(player.userId);
    const done = await setBlocked(player.userId, false);
    setBusy(null);
    if (done) {
      setList(
        (before) => before && { ...before, items: before.items.filter((p) => p.userId !== player.userId) },
      );
      showToast(format(t.unblocked, { name: player.firstName }));
    } else {
      showToast(t.blockFailed);
    }
  }

  return (
    <Sheet name={BLOCKED_SHEET} title={t.blockedPeople} closeLabel={messages.sheet.close} height={70}>
      {list === null ? <p className={styles.note}>{t.blockedFailed}</p> : null}
      {list && list.items.length === 0 ? <p className={styles.note}>{t.noBlocked}</p> : null}
      {list && list.items.length > 0 ? (
        <ul className={styles.blocked} aria-label={t.blockedPeople}>
          {list.items.map((player) => (
            <li key={player.userId} className={styles.blockedRow}>
              <Avatar name={player.initial} />
              <span className={styles.blockedName}>{player.firstName}</span>
              <button
                type="button"
                className={styles.rowButton}
                aria-label={format(t.unblockLabel, { name: player.firstName })}
                disabled={busy !== null}
                onClick={() => void unblock(player)}
              >
                {t.unblock}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {list?.nextCursor ? (
        <button type="button" className={styles.more} onClick={() => void more()}>
          {t.more}
        </button>
      ) : null}
    </Sheet>
  );
}
