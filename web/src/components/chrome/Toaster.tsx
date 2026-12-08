"use client";

import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import styles from "./chrome.module.css";
import { getServerToast, getToast, subscribeToast } from "./toast-store";
import { useTopLayerHost } from "./top-layer";

/**
 * Draws the toast, from the prototype's toastStyle: Abyss at 82% with blur and white text, at the top of
 * the screen. Mount it once per page; show toasts with showToast(). Screen readers announce each one.
 *
 * It is drawn inside the top open sheet, so it stays visible above sheets (see top-layer.ts).
 */
export function Toaster() {
  const host = useTopLayerHost();
  const toast = useSyncExternalStore(subscribeToast, getToast, getServerToast);
  if (!host) return null;

  return createPortal(
    // The live region stays in place; each toast is a new node inside it, so the same text shown twice is
    // announced twice.
    <div role="status" className={styles.toastRegion}>
      {toast.message && (
        <div key={toast.id} className={styles.toast} data-visible={toast.visible || undefined}>
          {toast.message}
        </div>
      )}
    </div>,
    host,
  );
}
