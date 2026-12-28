"use client";

import { useRef, useState } from "react";

import { SwitchRow } from "@/components/controls";
import { plural } from "@/features/games/card";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";

import { closing, Button, ChoiceRow, Icon, ListField, Notice, TextArea, type NoticeContent } from "../ui";
import { merged } from "../merge";
import { loadVenue } from "../venue";
import { useChangeVenue, useVenue } from "../venue-context";
import {
  aheadChoices,
  amountOf,
  cancelChoices,
  lengthChoices,
  noticeChoices,
  STEPS,
  toggleLength,
  type Rules,
} from "./rules";
import { saveAbout, saveRules, setAppBookings, setWhatsApp } from "./save";
import styles from "./settings.module.css";

/**
 * How players book by themselves (COURTAL-242): on WhatsApp, in the Courtal app, and the rules for both. Turning a
 * switch on is all it takes; the rules start with usual values.
 */
export function PlayersSettings() {
  const messages = useMessages();
  const t = messages.venueSettings;
  const venue = useVenue();
  const change = useChangeVenue();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState<NoticeContent | null>(null);
  const notices = useRef(0);
  const { whatsapp, appBookings } = venue;

  function say(message: string) {
    notices.current += 1;
    setNotice({ id: notices.current, message });
  }

  async function turn(what: "whatsapp" | "app", enabled: boolean) {
    if (busy) return;
    setBusy(true);
    setProblem("");
    if (what === "whatsapp") {
      const outcome = await setWhatsApp(enabled);
      if (outcome.status === "done") change((now) => ({ ...now, whatsapp: outcome.value }));
      else setProblem(messages.management.actionFailed);
    } else {
      const outcome = await setAppBookings(enabled);
      if (outcome.status === "done") change((now) => ({ ...now, appBookings: outcome.value }));
      else setProblem(messages.management.actionFailed);
    }
    setBusy(false);
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      say(t.linkCopied);
    } catch {
      setProblem(t.linkNotCopied);
    }
  }

  return (
    <div className={styles.players}>
      {!(whatsapp.enabled && appBookings.enabled) && <p className={styles.lead}>{t.beforeOpening}</p>}
      <div className={styles.list}>
        <SwitchRow
          title={t.onWhatsApp}
          description={t.onWhatsAppText}
          checked={whatsapp.enabled}
          onChange={(on) => void turn("whatsapp", on)}
        />
        {whatsapp.enabled && (
          <div className={styles.link}>
            {whatsapp.link ? (
              <>
                <span className={styles.quiet}>{t.shareLink}</span>
                <a href={whatsapp.link} target="_blank" rel="noopener noreferrer">
                  {whatsapp.link}
                </a>
                <Button onClick={() => void copy(whatsapp.link!)}>{t.copyLink}</Button>
              </>
            ) : (
              <span className={styles.quiet}>{t.noLinkYet}</span>
            )}
          </div>
        )}
        <SwitchRow
          title={t.inApp}
          description={venue.listed ? t.inAppText : `${t.inAppText} ${t.notListedYet}`}
          checked={appBookings.enabled}
          onChange={(on) => void turn("app", on)}
        />
      </div>
      <p role="alert" className={styles.problem}>
        {problem}
      </p>
      <AboutForm onSaved={() => say(messages.management.changesSaved)} />
      <RulesForm onSaved={() => say(messages.management.changesSaved)} />
      <Notice notice={notice} onClose={(id) => setNotice(closing(id))} />
    </div>
  );
}

/** What players ask about, in the venue's own words: the WhatsApp bot answers with it. */
function AboutForm({ onSaved }: { onSaved: () => void }) {
  const messages = useMessages();
  const t = messages.venueSettings;
  const venue = useVenue();
  const change = useChangeVenue();
  const [about, setAbout] = useState(venue.about ?? "");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const outcome = await saveAbout(about);
    setBusy(false);
    if (outcome.status !== "done") return setFailed(true);
    change((now) => ({ ...now, about: outcome.value.about || null }));
    setAbout(outcome.value.about);
    onSaved();
  }

  return (
    <div className={styles.about}>
      <TextArea
        label={t.about}
        description={t.aboutText}
        placeholder={t.aboutPlaceholder}
        rows={4}
        maxLength={1000}
        value={about}
        onChange={(event) => setAbout(event.target.value)}
      />
      <p role="alert" className={styles.problem}>
        {failed ? messages.management.actionFailed : ""}
      </p>
      <Button
        className={styles.save}
        disabled={about.trim() === (venue.about ?? "")}
        aria-busy={busy || undefined}
        onClick={() => void save()}
      >
        {messages.management.save}
      </Button>
    </div>
  );
}

/** Closed to start with: the usual rules suit most venues. */
function RulesForm({ onSaved }: { onSaved: () => void }) {
  const messages = useMessages();
  const t = messages.venueSettings;
  const language = useLanguage();
  const venue = useVenue();
  const change = useChangeVenue();
  const [rules, setRules] = useState(venue.bookingRules);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  const [open, setOpen] = useState(false);
  const set = (next: Partial<Rules>) => setRules((now) => ({ ...now, ...next }));
  const changed = JSON.stringify(rules) !== JSON.stringify(venue.bookingRules);

  const amount = (minutes: number) => {
    const { unit, n } = amountOf(minutes);
    if (unit === "minutes") return format(messages.management.minutes, { n });
    return plural(
      n,
      unit === "days"
        ? { one: t.dayOne, other: t.dayOther, many: t.dayMany }
        : { one: t.hourOne, other: t.hourOther, many: t.hourMany },
      language,
    );
  };
  const before = (choices: number[], none: string) =>
    choices.map((minutes) => ({
      value: String(minutes),
      label: minutes === 0 ? none : format(t.before, { time: amount(minutes) }),
    }));

  async function save() {
    if (busy) return;
    setBusy(true);
    setFailed("");
    const outcome = await saveRules(rules);
    const newer = outcome.status === "changed" ? await loadVenue() : null;
    setBusy(false);
    if (newer?.status === "ready") {
      const { bookingRules } = newer.venue;
      setRules(merged(venue.bookingRules, rules, bookingRules));
      change((now) => ({ ...now, bookingRules }));
      return setFailed(messages.management.savedMeanwhile);
    }
    if (outcome.status !== "done") return setFailed(messages.management.actionFailed);
    change((now) => ({ ...now, bookingRules: outcome.value }));
    setRules(outcome.value);
    onSaved();
  }

  const saved = venue.bookingRules;
  return (
    <details className={styles.rules} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <span>
          <b>{t.rules}</b>
          <span className={styles.quiet}>
            {format(t.rulesNow, {
              lengths: saved.lengthsMinutes.join(", "),
              ahead: amount(saved.maxDaysAhead * 1440),
            })}
          </span>
        </span>
        <Icon name="down" />
      </summary>
      {open && (
        <div className={styles.rulesBody}>
          <p className={styles.quiet}>{t.rulesText}</p>
          <fieldset className={styles.lengths}>
            <legend>{t.lengths}</legend>
            {lengthChoices(rules.lengthsMinutes).map((length) => (
              <label key={length} className={styles.tick}>
                <input
                  type="checkbox"
                  data-small-target-ok // The whole label is 44 px.
                  checked={rules.lengthsMinutes.includes(length)}
                  onChange={() => set({ lengthsMinutes: toggleLength(rules.lengthsMinutes, length) })}
                />
                {format(messages.management.minutes, { n: length })}
              </label>
            ))}
          </fieldset>
          <ChoiceRow
            label={t.startsEvery}
            options={STEPS.map((step) => ({
              value: String(step),
              label: format(messages.management.minutes, { n: step }),
            }))}
            value={String(rules.slotStepMinutes)}
            onChange={(step) => set({ slotStepMinutes: Number(step) as Rules["slotStepMinutes"] })}
          />
          <ListField
            label={t.maxAhead}
            options={aheadChoices(rules.maxDaysAhead).map((days) => ({
              value: String(days),
              label: days === 0 ? t.onlyToday : amount(days * 1440),
            }))}
            value={String(rules.maxDaysAhead)}
            onChange={(event) => set({ maxDaysAhead: Number(event.target.value) })}
          />
          <ListField
            label={t.minNotice}
            options={before(noticeChoices(rules.minNoticeMinutes), t.untilStart)}
            value={String(rules.minNoticeMinutes)}
            onChange={(event) => set({ minNoticeMinutes: Number(event.target.value) })}
          />
          <ListField
            label={t.cancelNotice}
            options={before(cancelChoices(rules.cancelNoticeMinutes), t.untilStart)}
            value={String(rules.cancelNoticeMinutes)}
            onChange={(event) => set({ cancelNoticeMinutes: Number(event.target.value) })}
          />
          <p role="alert" className={styles.problem}>
            {failed}
          </p>
          <Button
            variant="primary"
            size="large"
            className={styles.save}
            disabled={!changed}
            aria-busy={busy || undefined}
            onClick={() => void save()}
          >
            {messages.management.save}
          </Button>
        </div>
      )}
    </details>
  );
}
