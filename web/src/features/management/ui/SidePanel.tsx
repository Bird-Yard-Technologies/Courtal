"use client";

import { useId, useRef, type ReactNode } from "react";

import { useMessages } from "@/i18n/client";

import { IconButton } from "./controls";
import styles from "./floating.module.css";
import { useDismiss } from "./use-dismiss";

/**
 * The panel on the right, for a new booking, editing one and blocking a time. Put it after the page's
 * content, inside the frame: the content makes room for it and stays in use. On a phone it covers the whole screen
 * (COURTAL-245). Render it only while open.
 */
export function SidePanel({
  title,
  onClose,
  footer,
  unsaved,
  stays,
  children,
}: {
  title: string;
  onClose: () => void;
  /** At the bottom: the main button, and what else can be done. */
  footer?: ReactNode;
  /** Something was typed. A click outside then only calls `onClose`, which asks first. */
  unsaved?: boolean;
  /** Clicks outside that are meant for the panel, which stays open. */
  stays?: (clicked: Element) => boolean;
  children: ReactNode;
}) {
  const t = useMessages();
  const panel = useRef<HTMLElement>(null);
  const titleId = useId();
  useDismiss(panel, onClose, undefined, { unsaved, stays });

  return (
    <section
      ref={panel}
      role="dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      className={styles.panel}
      data-side-panel
    >
      <div className={styles.panelHead}>
        <h2 id={titleId}>{title}</h2>
        <IconButton icon="close" label={t.sheet.close} onClick={onClose} />
      </div>
      <div className={styles.panelBody}>{children}</div>
      {footer && <div className={styles.panelFoot}>{footer}</div>}
    </section>
  );
}
