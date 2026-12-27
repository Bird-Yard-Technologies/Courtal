"use client";

import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from "react";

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
  useBackGesture(onClose);

  // The page someone goes Back from is kept, hidden, with its panel. Only a panel on screen counts as open, or the
  // page they come to stays hidden behind it (COURTAL-358).
  useLayoutEffect(() => {
    const el = panel.current;
    el?.setAttribute("data-side-panel", "open");
    return () => el?.setAttribute("data-side-panel", "");
  }, []);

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

type Watcher = { onclose: (() => void) | null; destroy: () => void };

/**
 * On a phone, where the panel is the whole screen, Android's Back closes it instead of leaving the page. Browsers
 * without CloseWatcher, such as Safari, go back a page, and the panel is still there on the way forward.
 */
function useBackGesture(onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const CloseWatcher = (window as { CloseWatcher?: new () => Watcher }).CloseWatcher;
    if (!CloseWatcher || !window.matchMedia("(max-width: 639.98px)").matches) return;
    let watcher: Watcher | undefined;
    const watch = () => {
      watcher = new CloseWatcher();
      watcher.onclose = () => {
        // Still open when it asks about something unsaved. After the next tap, Back is for the panel again.
        document.addEventListener("click", watch, { once: true });
        close.current();
      };
    };
    watch();
    return () => {
      document.removeEventListener("click", watch);
      watcher?.destroy();
    };
  }, []);
}
