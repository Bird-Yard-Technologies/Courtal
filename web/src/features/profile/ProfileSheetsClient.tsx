"use client";

import { useState, type FormEvent } from "react";

import { showToast } from "@/components/chrome";
import { Button, RadioGroup, TextInput } from "@/components/controls";
import { closeSheet, replaceSheet, Sheet, topSheet, useSheetParam, useSheetStack } from "@/components/sheet";
import { LEVEL_SHEET } from "@/features/level/LevelSheet";
import { useMessages } from "@/i18n/client";
import { format } from "@/i18n/messages";
import { useMe } from "@/lib/me";
import { isShortened, publicName } from "@/lib/public-name";

import { sportsToAdd, withPosition, withSport } from "./profile";
import { changeSports, saveName, useMyStats } from "./profile-data";
import styles from "./profile.module.css";
import type { ProfileReference } from "./reference-types";
import { ADD_SPORT_SHEET, NAME_SHEET, POSITION_SHEET } from "./sheet-names";

/** The longest first name the API takes. */
/** The API takes 100; longer than this does not fit where names are shown. */
const NAME_MAX = 40;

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
  const [refused, setRefused] = useState(false);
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
    if (saved === "refused") {
      setRefused(true);
      document.getElementById("profile-name")?.focus();
      return;
    }
    showToast(saved === "saved" ? t.nameSaved : t.nameFailed);
    if (saved === "saved") closeSheet();
  }

  return (
    <form className={styles.sheetForm} onSubmit={save}>
      <TextInput
        id="profile-name"
        label={t.nameField}
        value={value}
        onChange={(event) => {
          setDraft(event.target.value);
          setRefused(false);
        }}
        aria-invalid={refused || undefined}
        maxLength={NAME_MAX}
        autoComplete="given-name"
        aria-describedby={refused ? "profile-name-refused" : "profile-name-note"}
        required
      />
      {refused ? (
        <p id="profile-name-refused" role="alert" className={styles.sheetError}>
          {t.nameContact}
        </p>
      ) : (
        <p id="profile-name-note" className={styles.sheetNote} aria-live="polite">
          {isShortened(value) ? format(t.nameShown, { name: publicName(value) }) : t.nameNote}
        </p>
      )}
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
    const saved = await changeSports((sports) => withSport(sports, sportId));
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

/** The choice for no position, as a radio's value. */
const NO_PREFERENCE = "none";
/** The form's id, for the Save button in the sheet's footer. */
const POSITION_FORM = "profile-position-form";

/** The position you like to play in a sport that has positions, or no preference (COURTAL-195). */
export function PositionSheet({ reference }: { reference: ProfileReference }) {
  const messages = useMessages();
  const t = messages.profile;
  const { param, open } = useSheetParam(POSITION_SHEET);
  const sport = open ? reference.sports.find((one) => one.id === param) : undefined;
  const positions = sport ? reference.positions[sport.id] : undefined;
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The sheet starts again from your saved position each time it opens, and for each sport.
  const [shown, setShown] = useState(sport?.id);
  if (shown !== sport?.id) {
    setShown(sport?.id);
    setDraft(null);
  }

  const saved = me?.sports.find((one) => one.sportId === sport?.id)?.preferredPositionId ?? NO_PREFERENCE;
  const value = draft ?? saved;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!me || !sport || busy) return;
    if (value === saved) {
      closeSheet();
      return;
    }
    setBusy(true);
    const done = await changeSports((sports) =>
      withPosition(sports, sport.id, value === NO_PREFERENCE ? null : value),
    );
    setBusy(false);
    showToast(done ? t.positionSaved : t.positionFailed);
    if (done && topSheet() === `${POSITION_SHEET}:${sport.id}`) closeSheet();
  }

  return (
    <Sheet
      name={POSITION_SHEET}
      title={t.positionSheet}
      closeLabel={messages.sheet.close}
      height={82}
      desktop="dialog"
      footer={
        positions ? (
          <Button
            type="submit"
            form={POSITION_FORM}
            fullWidth
            disabled={!me || busy}
            aria-busy={busy || undefined}
          >
            {t.save}
          </Button>
        ) : undefined
      }
    >
      {sport && positions ? (
        <form id={POSITION_FORM} className={styles.sheetForm} onSubmit={save}>
          <RadioGroup
            legend={format(t.positionQuestion, { sport: sport.label })}
            name={`position-${sport.id}`}
            options={[
              ...positions.map((position) => ({ value: position.id, label: position.label })),
              { value: NO_PREFERENCE, label: t.noPreference },
            ]}
            value={me ? value : null}
            onChange={setDraft}
          />
          <p className={styles.sheetNote}>{t.positionNote}</p>
        </form>
      ) : null}
    </Sheet>
  );
}
