"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import { openSheet } from "@/components/sheet";
import { format } from "@/i18n";
import { useMessages } from "@/i18n/client";

import { REPORT_SHEET, rememberReported } from "./ReportSheet";
import { reportParam } from "./safety-api";
import styles from "./safety.module.css";

/**
 * The menu of another person's chat message (COURTAL-171): a "⋯" button beside the bubble that opens a
 * small menu with Report. Escape or a tap elsewhere closes it, and the focus goes back to the button.
 */
export function MessageMenu({ messageId, name, text }: { messageId: string; name: string; text: string }) {
  const t = useMessages().safety;
  const id = useId();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const item = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    item.current?.focus();
    const away = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && open) {
      // Only the menu closes: the chat sheet stays open.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      button.current?.focus();
    }
  }

  function report() {
    setOpen(false);
    const param = reportParam({ kind: "message", messageId });
    rememberReported(param, { name, text });
    openSheet(`${REPORT_SHEET}:${param}`);
  }

  return (
    <div ref={root} className={styles.messageMenu} data-open={open || undefined} onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        className={styles.dots}
        aria-label={format(t.messageOptions, { name })}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        onClick={() => setOpen(!open)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="5" cy="12" r="1.8" fill="currentColor" />
          <circle cx="12" cy="12" r="1.8" fill="currentColor" />
          <circle cx="19" cy="12" r="1.8" fill="currentColor" />
        </svg>
      </button>
      {open ? (
        <div
          id={`${id}-menu`}
          role="menu"
          aria-label={format(t.messageOptions, { name })}
          className={styles.menu}
        >
          <button ref={item} type="button" role="menuitem" className={styles.menuItem} onClick={report}>
            {t.report}
          </button>
        </div>
      ) : null}
    </div>
  );
}
