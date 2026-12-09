"use client";

import { useId, useLayoutEffect, useRef, type RefObject } from "react";

import { CourtalSymbol } from "@/components/chrome";
import type { Messages } from "@/i18n/messages";

import styles from "./share.module.css";

export type ShareMenuProps = {
  open: boolean;
  /** "Football 6v6, Sat 19:00" */
  title: string;
  /** "courtal.app/g/7KQ2" */
  link: string;
  /** The invite message, link included. */
  text: string;
  texts: Messages["share"];
  /** The icons of the prototype's share panel, from SHARE_APPS in the seed. */
  icons: { whatsapp: string; mail: string };
  /** Where focus goes back to: Share invite. Safari does not focus a button on click, so it is passed in. */
  returnFocus: RefObject<HTMLElement | null>;
  onClose: () => void;
  onCopyMessage: () => void;
};

/**
 * Share invite where the browser has no share sheet of its own, as on most desktops: WhatsApp, email and
 * Copy message, in the look of the prototype's share panel. It closes with Escape, a tap outside or a pick,
 * and focus goes back to Share invite.
 */
export function ShareMenu({
  open,
  title,
  link,
  text,
  texts,
  icons,
  returnFocus,
  onClose,
  onCopyMessage,
}: ShareMenuProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      opener.current =
        returnFocus.current ??
        (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      el.showModal();
    } else if (!open && el.open) {
      el.close();
      if (opener.current?.isConnected) opener.current.focus();
    }
  }, [open, returnFocus]);

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(text)}`;
  const email = `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text)}`;

  return (
    <dialog
      ref={dialog}
      className={styles.menu}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog itself.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {/* Empty while closed, so its texts are not found twice on the page. */}
      {open ? (
        <>
          <div className={styles.menuHead}>
            <span className={styles.menuSymbol} aria-hidden="true">
              <CourtalSymbol size={29} />
            </span>
            <div className={styles.menuHeadText}>
              <h2 id={titleId} className={styles.menuTitle}>
                {title}
              </h2>
              <p className={styles.menuLink}>{link}</p>
            </div>
          </div>
          <div className={styles.menuDivider} />
          <div className={styles.menuApps}>
            <MenuApp href={whatsapp} icon={icons.whatsapp} label={texts.whatsapp} onPick={onClose} newTab />
            <MenuApp href={email} icon={icons.mail} label={texts.email} onPick={onClose} />
          </div>
          <div className={styles.menuRows}>
            <button type="button" className={styles.menuRow} onClick={onCopyMessage}>
              {texts.copyMessage}
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <rect
                  x="9"
                  y="9"
                  width="11"
                  height="11"
                  rx="2.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                />
                <path
                  d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
        </>
      ) : null}
    </dialog>
  );
}

function MenuApp({
  href,
  icon,
  label,
  onPick,
  newTab = false,
}: {
  href: string;
  icon: string;
  label: string;
  onPick: () => void;
  newTab?: boolean;
}) {
  return (
    <a
      href={href}
      className={styles.menuApp}
      onClick={onPick}
      {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      <span className={styles.menuAppIcon} aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 24 24">
          <path
            d={icon}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span>{label}</span>
    </a>
  );
}
