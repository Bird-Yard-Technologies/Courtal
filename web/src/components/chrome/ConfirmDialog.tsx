"use client";

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";

import styles from "./chrome.module.css";

export type ConfirmDialogProps = {
  open: boolean;
  /** "Cancel this game?" */
  title: string;
  /** One line: "Everyone who joined gets a message." */
  body: string;
  /** Under the line, such as a box to tick. */
  children?: ReactNode;
  /** The neutral button: "Keep it", "Stay". Escape does the same. */
  cancelLabel: string;
  /** The destructive action, in danger red: "Cancel game", "Leave". */
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * The iOS-style alert shown before a destructive action, from the prototype's confirm dialog: a title, one
 * line of text, the neutral button and the action in danger red.
 *
 * It is a native modal dialog with the alertdialog role. Focus starts on the neutral button, as on iOS, so
 * pressing Enter by habit never destroys anything. Tab moves between the two buttons, Escape is the neutral
 * button, and focus goes back to what opened it. As on iOS, a tap outside does nothing.
 */
export function ConfirmDialog({
  open,
  title,
  body,
  children,
  cancelLabel,
  confirmLabel,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const bodyId = useId();

  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      el.showModal();
      cancelButton.current?.focus();
    } else if (!open && el.open) {
      el.close();
      const back = opener.current;
      const active = document.activeElement;
      if (back?.isConnected && (!active || active === document.body || el.contains(active))) back.focus();
    }
  }, [open]);

  return (
    <dialog
      ref={dialog}
      className={styles.confirm}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onCancel={(event) => {
        // Escape: the parent closes it by setting open to false.
        event.preventDefault();
        onCancel();
      }}
    >
      <div className={styles.confirmText}>
        <h2 id={titleId} className={styles.confirmTitle}>
          {title}
        </h2>
        <p id={bodyId} className={styles.confirmBody}>
          {body}
        </p>
        {children}
      </div>
      <div className={styles.confirmButtons}>
        <button ref={cancelButton} type="button" className={styles.confirmCancel} onClick={onCancel}>
          {cancelLabel}
        </button>
        <button type="button" className={styles.confirmAction} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
