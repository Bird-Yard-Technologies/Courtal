"use client";

import { Icon } from "../ui";
import styles from "./settings.module.css";

/**
 * Moves the row that is open up or down its list. The first cannot go up and the last cannot go down, but the
 * button keeps the keyboard's focus then, and also when the page puts the row in its new place: the next key,
 * such as Escape, still reaches the form.
 */
export function MoveButtons({
  up,
  down,
  first,
  last,
  onMove,
}: {
  /** What the buttons are called. */
  up: string;
  down: string;
  first: boolean;
  last: boolean;
  onMove: (by: -1 | 1) => Promise<void>;
}) {
  const button = (by: -1 | 1, label: string, off: boolean) => (
    <button
      type="button"
      aria-label={label}
      aria-disabled={off || undefined}
      onClick={(event) => {
        if (off) return;
        const pressed = event.currentTarget;
        void onMove(by).then(() =>
          requestAnimationFrame(() => {
            const lost = !document.activeElement || document.activeElement === document.body;
            if (lost && pressed.isConnected) pressed.focus();
          }),
        );
      }}
    >
      <Icon name={by === -1 ? "up" : "down"} />
    </button>
  );
  return (
    <div className={styles.order}>
      {button(-1, up, first)}
      {button(1, down, last)}
    </div>
  );
}
