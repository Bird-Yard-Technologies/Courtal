"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

import { useMessages } from "@/i18n/client";

import { IconButton } from "./controls";
import styles from "./floating.module.css";
import { Icon, type IconName } from "./Icon";
import { useDismiss } from "./use-dismiss";

const GAP = 12;
const EDGE = 8;

type Size = { width: number; height: number };

/** Next to what was clicked: on its right, or its left when there is no room, and always on the screen. */
export function placeBeside(anchor: { left: number; right: number; top: number }, card: Size, screen: Size) {
  const within = (value: number, size: number, room: number) =>
    Math.max(EDGE, Math.min(value, room - EDGE - size));
  const right = anchor.right + GAP;
  const left = anchor.left - GAP - card.width;
  const fits = right + card.width + EDGE <= screen.width;
  return {
    left: fits ? right : left >= EDGE ? left : within(anchor.right - card.width, card.width, screen.width),
    top: within(anchor.top, card.height, screen.height),
  };
}

/**
 * The small card next to a booking, for a quick look and the one or two things done most. A coloured band
 * says how the booking stands. Render it only while open.
 */
export function SmallCard({
  anchor,
  label,
  tone,
  icon,
  band,
  onClose,
  children,
}: {
  /** What was clicked. The card stays next to it while the calendar scrolls. */
  anchor: HTMLElement;
  /** What screen readers say when it opens, such as the customer's name. */
  label: string;
  /** due: yellow. paid: green. blocked: grey. */
  tone: "due" | "paid" | "blocked";
  icon: IconName;
  band: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useMessages();
  const card = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    const place = () => {
      const { left, top } = placeBeside(
        anchor.getBoundingClientRect(),
        { width: el.offsetWidth, height: el.offsetHeight },
        { width: document.documentElement.clientWidth, height: window.innerHeight },
      );
      el.style.left = `${left}px`;
      el.style.top = `${top}px`;
    };
    place();
    // Its own height changes too, when "Am încasat" goes away.
    const resized = new ResizeObserver(place);
    resized.observe(el);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      resized.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor]);
  useDismiss(card, onClose, anchor);

  return (
    <div ref={card} role="dialog" aria-label={label} tabIndex={-1} className={styles.card}>
      <div className={styles.band} data-tone={tone}>
        <Icon name={icon} size={22} />
        <div className={styles.bandText}>{band}</div>
        <IconButton icon="close" label={t.sheet.close} onClick={onClose} />
      </div>
      <div className={styles.cardBody}>{children}</div>
    </div>
  );
}
