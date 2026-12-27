"use client";

import { useMessages } from "@/i18n/client";
import { loadAgain } from "@/lib/load-again";

import styles from "./load-failed.module.css";

/** Says that something could not be loaded, with "Try again" under it (COURTAL-321). */
export function LoadFailed({
  text,
  className,
  onRetry = loadAgain,
}: {
  text: string;
  className?: string;
  /** Loads it again. Without it, everything on the screen that follows `useLoadVersion` does. */
  onRetry?: () => void;
}) {
  const t = useMessages().requests;
  return (
    <div className={className} role="status">
      {text}
      <button type="button" className={styles.again} onClick={() => onRetry()}>
        {t.tryAgain}
      </button>
    </div>
  );
}
