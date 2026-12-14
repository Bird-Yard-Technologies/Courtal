"use client";

import { useState, type FormEvent } from "react";

import { showToast } from "@/components/chrome";
import { Button, TextInput } from "@/components/controls";
import { closeSheet, replaceSheet, Sheet, useSheetStack } from "@/components/sheet";
import { LEVEL_SHEET } from "@/features/level/LevelSheet";
import { useMessages } from "@/i18n/client";
import { useMe } from "@/lib/me";

import { sportsToAdd } from "./profile";
import { saveName, saveSports, useMyStats } from "./profile-data";
import styles from "./profile.module.css";
import type { ProfileReference } from "./reference-types";
import { ADD_SPORT_SHEET, NAME_SHEET } from "./sheet-names";

/** The longest first name the API takes. */
const NAME_MAX = 100;

/** Changing your name (decision D3): it starts as the name from Google or Apple, or the email before "@". */
export function NameSheet() {
  const messages = useMessages();
  const t = messages.profile;
  return (
    <Sheet
      name={NAME_SHEET}
      title={t.nameSheet}
      closeLabel={messages.sheet.close}
      height={62}
      desktop="dialog"
    >
      <NameForm />
    </Sheet>
  );
}

/** The form inside the sheet, so it starts again from your current name each time the sheet opens. */
function NameForm() {
  const t = useMessages().profile;
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const value = draft ?? me?.firstName ?? "";
  const name = value.trim();

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!me || !name || busy) return;
    if (name === me.firstName) {
      closeSheet();
      return;
    }
    setBusy(true);
    const saved = await saveName(name);
    setBusy(false);
    showToast(saved ? t.nameSaved : t.nameFailed);
    if (saved) closeSheet();
  }

  return (
    <form className={styles.sheetForm} onSubmit={save}>
      <TextInput
        label={t.nameField}
        value={value}
        onChange={(event) => setDraft(event.target.value)}
        maxLength={NAME_MAX}
        autoComplete="given-name"
        aria-describedby="profile-name-note"
        required
      />
      <p id="profile-name-note" className={styles.sheetNote}>
        {t.nameNote}
      </p>
      <Button type="submit" fullWidth disabled={!me || !name || busy} aria-busy={busy || undefined}>
        {t.save}
      </Button>
    </form>
  );
}

/**
 * Adding a sport you play. It shows on the Level card, and its level survey opens in place of this sheet;
 * closing that leaves the sport without a level, to take the survey later from the card.
 */
export function AddSportSheet({ reference }: { reference: ProfileReference }) {
  const messages = useMessages();
  const t = messages.profile;
  const open = useSheetStack().some((entry) => entry === ADD_SPORT_SHEET);
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;
  const stats = useMyStats(open && !!me);
  const [busy, setBusy] = useState(false);
  // The list waits for your numbers, so a sport you already played never shows and then goes.
  const choices = me && stats !== undefined ? sportsToAdd(me.sports, stats, reference) : [];

  async function add(sportId: string) {
    if (!me || busy) return;
    setBusy(true);
    const saved = await saveSports([...me.sports, { sportId, levelId: null, preferredPositionId: null }]);
    setBusy(false);
    if (saved) replaceSheet(`${LEVEL_SHEET}:${sportId}`);
    else showToast(t.sportFailed);
  }

  return (
    <Sheet
      name={ADD_SPORT_SHEET}
      title={t.sportSheet}
      closeLabel={messages.sheet.close}
      height={62}
      desktop="dialog"
    >
      {me && stats !== undefined && choices.length === 0 ? (
        <p className={styles.sheetNote}>{t.allSportsAdded}</p>
      ) : null}
      {choices.length ? (
        <div className={styles.sheetGroup}>
          {choices.map((sport) => (
            <button
              key={sport.id}
              type="button"
              className={styles.sheetRow}
              disabled={busy}
              onClick={() => add(sport.id)}
            >
              {sport.label}
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" className={styles.chevron}>
                <path
                  d="M12 5v14M5 12h14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          ))}
        </div>
      ) : null}
    </Sheet>
  );
}
