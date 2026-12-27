"use client";

import { openSheet } from "@/components/sheet";
import { useMessages } from "@/i18n/client";

import styles from "./assistant.module.css";
import { MicrophoneIcon } from "./MicrophoneIcon";
import { ASSISTANT_SHEET, startWhenOpen, useVoice } from "./use-voice";

/** The round button between the two pairs of tabs, also in the desktop rail. Only for accounts with the assistant. */
export function AssistantButton() {
  const t = useMessages().assistant;
  const voice = useVoice(true);
  if (!voice?.available) return null;
  return (
    <button
      type="button"
      className={styles.tabButton}
      aria-label={t.button}
      aria-haspopup="dialog"
      onClick={() => {
        if (voice.secondsLeft > 0) startWhenOpen();
        openSheet(ASSISTANT_SHEET);
      }}
    >
      <MicrophoneIcon size={24} />
    </button>
  );
}
