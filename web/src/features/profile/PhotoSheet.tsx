"use client";

import { useRef, useState } from "react";

import { Avatar } from "@/components/cards";
import { showToast } from "@/components/chrome";
import { Button } from "@/components/controls";
import { closeSheet, Sheet } from "@/components/sheet";
import { useMessages } from "@/i18n/client";
import { useMe } from "@/lib/me";

import { PHOTO_TYPES, removePhoto, savePhoto } from "./photo";
import styles from "./profile.module.css";
import { PHOTO_SHEET } from "./sheet-names";

/** Your photo (COURTAL-206): who sees it, choosing one in place of the one you have, and removing it. */
export function PhotoSheet() {
  const messages = useMessages();
  const t = messages.profile;
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function save(file: File | undefined) {
    if (!file || busy) return;
    setBusy(true);
    const result = await savePhoto(file);
    setBusy(false);
    if (result === "saved") {
      showToast(t.photoSaved);
      closeSheet();
      return;
    }
    showToast(
      result === "unusable" ? t.photoUnusable : result === "too-many" ? t.photoTooMany : t.photoFailed,
    );
  }

  async function remove() {
    if (busy) return;
    setBusy(true);
    const done = await removePhoto();
    setBusy(false);
    showToast(done ? t.photoRemoved : t.photoFailed);
    if (done) closeSheet();
  }

  return (
    <Sheet
      name={PHOTO_SHEET}
      title={t.photoSheet}
      closeLabel={messages.sheet.close}
      height={72}
      desktop="dialog"
    >
      <div className={styles.photoSheet} aria-busy={busy || undefined}>
        <Avatar name={me?.firstName ?? ""} photo={me?.avatarUrl} tone="you" size="huge" />
        <p className={styles.sheetNote}>{t.photoNote}</p>
        <input
          ref={picker}
          type="file"
          accept={PHOTO_TYPES.join(",")}
          aria-label={t.choosePhoto}
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Emptied, so the same file can be chosen again after a failure.
            event.target.value = "";
            void save(file);
          }}
        />
        <Button fullWidth disabled={!me || busy} onClick={() => picker.current?.click()}>
          {me?.avatarUrl ? t.changePhoto : t.choosePhoto}
        </Button>
        {me?.avatarUrl ? (
          <Button variant="white" fullWidth disabled={busy} onClick={() => void remove()}>
            {t.removePhoto}
          </Button>
        ) : null}
      </div>
    </Sheet>
  );
}
