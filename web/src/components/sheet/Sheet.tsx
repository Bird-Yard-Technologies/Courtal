"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

import { closeSheet, parseEntry, useSheetStack } from "./sheet-stack";
import styles from "./sheet.module.css";
import { useSwipeToClose } from "./use-swipe-to-close";

export type SheetProps = {
  /** The sheet's name in the URL. `openSheet("game:42")` opens the sheet named "game" with "42". */
  name: string;
  /** The title, shown at the top and read out when the sheet opens. */
  title: ReactNode;
  /** Keep the title for screen readers only, for sheets whose top is an image card. */
  hideTitle?: boolean;
  /** The label of the grabber and of the desktop close button, in the page's language. */
  closeLabel: string;
  /** The sheet's height on phones, in percent of the screen: 62 to 95 in the prototype. */
  height?: number;
  /** On desktop (decision D1): a side panel for long sheets, a centred dialog for short steps. */
  desktop?: "panel" | "dialog";
  /** Stays at the bottom while the content scrolls, such as the sheet's main button. */
  footer?: ReactNode;
  /** The content, or a function that gets the parameter from the URL. */
  children: ReactNode | ((param: string | undefined) => ReactNode);
};

/**
 * Puts the sheets that belong above this one back on top of it. The browser lets only the dialog opened last be used,
 * and after a refresh or from a link several open at once, in the page's order and not the stack's (COURTAL-365).
 */
function raise(entries: readonly string[]) {
  for (const entry of entries) {
    const above = document.querySelector<HTMLDialogElement>(
      `dialog[data-sheet="${parseEntry(entry).name}"][open]`,
    );
    if (!above) continue;
    above.close();
    above.showModal();
    above.focus();
  }
}

/** How long to wait for the closing animation before removing the sheet anyway. */
const CLOSE_FALLBACK_MS = 800;

/**
 * The iOS-style sheet. It slides up from the bottom, closes with a swipe down, a tap on the backdrop or
 * Escape, and has no back or close button (kit rule). Sheets stack: opening one from another covers it,
 * and closing the top one uncovers the one below. Each open sheet is in the URL (see sheet-stack.ts).
 *
 * It is a native modal dialog, so focus stays inside and the page behind cannot be used. Focus moves to
 * the sheet when it opens and back to what opened it when it closes.
 *
 * On desktop it becomes a side panel or a centred dialog, with a close button (D1).
 */
export function Sheet({
  name,
  title,
  hideTitle = false,
  closeLabel,
  height = 90,
  desktop = "panel",
  footer,
  children,
}: SheetProps) {
  const stack = useSheetStack();
  let index = -1;
  for (let i = stack.length - 1; i >= 0; i--) {
    if (parseEntry(stack[i]).name === name) {
      index = i;
      break;
    }
  }
  const present = index !== -1;
  const isTop = present && index === stack.length - 1;
  const covered = present && !isTop;

  // Stay mounted while the closing animation runs, with the last parameter.
  const [mounted, setMounted] = useState(present);
  const [shown, setShown] = useState(false);
  const [param, setParam] = useState(present ? parseEntry(stack[index]).param : undefined);
  const currentParam = present ? parseEntry(stack[index]).param : param;
  if (present && !mounted) setMounted(true);
  if (currentParam !== param) setParam(currentParam);

  const dialog = useRef<HTMLDialogElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const titleId = useId();

  const close = () => {
    if (isTop) closeSheet();
  };
  const swipe = useSwipeToClose(
    () => ({ surface: surface.current, body: body.current, backdrop: backdrop.current }),
    close,
    isTop,
  );

  // The sheets over this one, for when it opens after them.
  const above = useRef<readonly string[]>([]);
  useLayoutEffect(() => {
    above.current = present ? stack.slice(index + 1) : [];
  });

  // Open: show the modal dialog, move focus into it, then start the animation on the next frames.
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!mounted || !present || !el) return;
    if (!el.open) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      el.showModal();
      el.focus();
      raise(above.current);
    }
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setShown(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [mounted, present]);

  const finish = () => {
    const el = dialog.current;
    if (el?.open) el.close();
    if (surface.current) surface.current.style.transform = "";
    if (backdrop.current) backdrop.current.style.opacity = "";
    // Give focus back to what opened the sheet, unless the user has already moved it elsewhere. Some
    // browsers leave it on the closed dialog.
    const back = opener.current;
    const active = document.activeElement;
    if (back?.isConnected && (!active || active === document.body || el?.contains(active))) {
      back.focus();
    }
    setShown(false);
    setMounted(false);
  };
  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  });

  // Closed from the URL: remove the sheet once the animation has run, or after a while in any case.
  useEffect(() => {
    if (present || !mounted) return;
    const timer = setTimeout(() => finishRef.current(), CLOSE_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [present, mounted]);

  if (!mounted) return null;

  const state = present && shown ? "open" : "closed";
  const content = typeof children === "function" ? children(param) : children;

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      data-sheet={name}
      data-state={state}
      data-covered={covered || undefined}
      data-level={present ? index : undefined}
      data-desktop={desktop}
      aria-labelledby={titleId}
      tabIndex={-1}
      style={{ "--sheet-height": `${height}dvh` } as CSSProperties}
      onCancel={(event) => {
        // React passes on the events of a dialog inside the sheet, such as a menu: those are not for the sheet.
        if (event.target !== event.currentTarget) return;
        // Escape: animate out instead of disappearing at once.
        event.preventDefault();
        close();
      }}
      onClose={(event) => {
        if (event.target !== event.currentTarget) return;
        // Only put back on top of another sheet.
        if (event.currentTarget.open) return;
        // The browser closed it on its own (some do after repeated Escapes): keep the URL in step.
        if (present) {
          finish();
          if (isTop) closeSheet();
        }
      }}
    >
      <div ref={backdrop} className={styles.backdrop} aria-hidden="true" onClick={close} />
      <div
        ref={surface}
        className={styles.surface}
        onTransitionEnd={(event) => {
          if (event.target === event.currentTarget && !present) finish();
        }}
      >
        <button
          type="button"
          className={styles.grabber}
          aria-label={closeLabel}
          // 24 px high, as in the kit: an agreed exception to the 44 px rule (see sheet.module.css).
          data-small-target-ok
          onPointerDown={swipe.onPointerDown}
          onPointerMove={swipe.onPointerMove}
          onPointerUp={swipe.onPointerUp}
          onPointerCancel={swipe.onPointerCancel}
          onClick={() => {
            if (!swipe.wasSwipe()) close();
          }}
        >
          <span className={styles.grabberBar} />
        </button>
        <button type="button" className={styles.closeButton} aria-label={closeLabel} onClick={close}>
          <span className={styles.closeCircle} aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24">
              <path
                d="M6 6l12 12M18 6 6 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
          </span>
        </button>
        <div ref={body} className={styles.body}>
          <h2 id={titleId} className={hideTitle ? styles.hiddenTitle : `text-sheet-title ${styles.title}`}>
            {title}
          </h2>
          {content}
        </div>
        {footer && <div className={styles.footer}>{footer}</div>}
      </div>
    </dialog>
  );
}
