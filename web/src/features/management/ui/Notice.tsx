"use client";

import { useEffect, useRef, useState } from "react";

import styles from "./floating.module.css";
import { Icon } from "./Icon";

/** Long enough to read it and reach "Renunță". */
export const NOTICE_MS = 8000;

export type NoticeContent = {
  /** New with every message, so the same words shown twice count as two. */
  id: number;
  message: string;
  /** Something is not there any more, or was not saved: without the tick. */
  bad?: boolean;
  /** Takes back what was just done. */
  undo?: { label: string; onUndo: () => void };
};

/**
 * The message at the bottom after something was saved, with a way to take it back. It goes away by itself,
 * but not while the mouse or the keyboard is on it. Keep it on the page and give it `null` for no message:
 * screen readers only announce changes inside something that was already there.
 */
export function Notice({ notice, onClose }: { notice: NoticeContent | null; onClose: () => void }) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  const id = notice?.id;
  // The message the mouse or the keyboard is on.
  const [heldId, setHeldId] = useState<number>();
  const held = id !== undefined && heldId === id;
  useEffect(() => {
    if (id === undefined || held) return;
    const timer = setTimeout(() => close.current(), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [id, held]);

  return (
    <div role="status">
      {notice && (
        <div
          key={notice.id}
          className={styles.notice}
          onMouseEnter={() => setHeldId(id)}
          onMouseLeave={() => setHeldId(undefined)}
          onFocus={() => setHeldId(id)}
          onBlur={() => setHeldId(undefined)}
        >
          {!notice.bad && <Icon name="check" weight={2.8} />}
          {notice.message}
          {notice.undo && (
            <button
              type="button"
              onClick={() => {
                notice.undo?.onUndo();
                onClose();
              }}
            >
              {notice.undo.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
