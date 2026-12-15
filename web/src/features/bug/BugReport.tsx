"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { BugReportPill, CornerSlot, showToast } from "@/components/chrome";
import {
  Button,
  Chip,
  FormPart,
  RowButton,
  SegmentedControl,
  SwitchRow,
  TextArea,
} from "@/components/controls";
import { closeSheet, openSheet, parseEntry, Sheet, topSheet, useSheetStack } from "@/components/sheet";
import { tabOf } from "@/components/shell";
import { format } from "@/i18n";
import { useMessages } from "@/i18n/client";
import { browserApi, csrfHeaders } from "@/lib/api/browser";

import { loadCapture, snapshot } from "./capture";
import { APP_VERSION, deviceInfo } from "./device";
import {
  areaOf,
  BUG_AREAS,
  BUG_SEVERITIES,
  BUG_SHEET,
  freshDraft,
  imageOk,
  IMAGE_TYPES,
  screenOf,
  TEXT_MAX,
  toFormData,
  type BugDraft,
} from "./report";
import styles from "./bug.module.css";

/** Whether Home shows a request's results (`/?request=`), which belong to Find a match. */
function showsResults(): boolean {
  return new URLSearchParams(window.location.search).has("request");
}

/**
 * The bug report (COURTAL-98, screenshot `20-bug`): the "Something not working?" pill in the top right
 * corner of every in-app screen, also above open sheets, and the form it opens.
 *
 * - **The pill** copies the page for the screenshot first (see capture.ts), then opens the form on top of
 *   whatever is open. "Where" starts on the screen it was tapped on.
 * - **Send report** needs "What happened?". It sends the form with the device, the browser and the
 *   website's version, and the screenshot when "Add a screenshot" is on. Then the form closes, which
 *   uncovers the sheet that was open before.
 * - **No screenshot:** when the page could not be drawn, the form offers to choose an image instead.
 */
export function BugReport() {
  const messages = useMessages();
  const t = messages.bug;
  const id = useId();
  const stack = useSheetStack();
  const tab = tabOf(useSelectedLayoutSegment());

  const [draft, setDraft] = useState<BugDraft>(() => freshDraft("home"));
  /** The screen the pill was tapped on, for the team. */
  const [screen, setScreen] = useState("");
  /** The page's picture: still being drawn, or null when it could not be. */
  const shot = useRef<Promise<Blob | null>>(Promise.resolve(null));
  const [shotFailed, setShotFailed] = useState(false);
  /** The image the person chose instead. */
  const [picked, setPicked] = useState<File | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const starting = useRef(false);
  /** Counts the forms opened, so an older picture never lands in a newer form. */
  const run = useRef(0);
  const file = useRef<HTMLInputElement>(null);

  // The screenshot library is fetched once the page is idle, so the first tap does not wait for it.
  useEffect(() => {
    const load = () => void loadCapture().catch(() => {});
    if (typeof window.requestIdleCallback === "function") {
      const handle = window.requestIdleCallback(load, { timeout: 5000 });
      return () => window.cancelIdleCallback(handle);
    }
    const timer = window.setTimeout(load, 2000);
    return () => window.clearTimeout(timer);
  }, []);

  async function start() {
    // The pill also shows above the form itself, where it does nothing, as in the prototype.
    if (starting.current || parseEntry(topSheet() ?? "").name === BUG_SHEET) return;
    starting.current = true;
    const results = tab === "home" && showsResults();
    const area = areaOf(tab, stack, results);
    const where = screenOf(tab, stack, results);
    // The page is copied before the form covers it.
    const pending = await snapshot();
    starting.current = false;

    const mine = ++run.current;
    setDraft(freshDraft(area));
    setScreen(where);
    setPicked(null);
    setMissing(false);
    setShotFailed(!pending);
    shot.current = pending ? pending() : Promise.resolve(null);
    void shot.current.then((blob) => {
      if (!blob && run.current === mine) setShotFailed(true);
    });
    openSheet(BUG_SHEET);
  }

  function change(next: Partial<BugDraft>) {
    setDraft((current) => ({ ...current, ...next }));
    if (next.text?.trim()) setMissing(false);
  }

  function pick(chosen: File | undefined) {
    if (!chosen) return;
    if (imageOk(chosen)) setPicked(chosen);
    else showToast(t.badImage);
  }

  async function send() {
    if (busy) return;
    const text = draft.text.trim();
    if (!text) {
      showToast(t.needText);
      setMissing(true);
      document.getElementById(`${id}-text`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const image = draft.screenshot ? (picked ?? (await shot.current)) : null;
      const api = browserApi();
      const { response } = await api.POST("/api/v1/bug-reports", {
        body: {
          area: draft.area,
          text,
          severity: draft.severity,
          screen: screen || undefined,
          ...(await deviceInfo()),
          appVersion: APP_VERSION || undefined,
        },
        bodySerializer: (fields) => toFormData(fields, image),
        headers: await csrfHeaders(api),
      });
      if (response.ok) {
        showToast(t.sent);
        // Back to the sheet that was open before.
        if (parseEntry(topSheet() ?? "").name === BUG_SHEET) closeSheet();
      } else {
        showToast(response.status === 429 ? t.tooMany : t.failed);
      }
    } catch {
      showToast(t.failed);
    } finally {
      setBusy(false);
    }
  }

  const empty = !draft.text.trim();

  return (
    <>
      <CornerSlot>
        <BugReportPill label={t.title} onClick={start} />
      </CornerSlot>

      <Sheet
        name={BUG_SHEET}
        title={t.title}
        closeLabel={messages.sheet.close}
        height={94}
        footer={
          <Button
            fullWidth
            // Greyed out until there is text, as in the prototype, yet it still answers a tap: it says what
            // is missing.
            aria-disabled={empty || undefined}
            className={empty ? styles.incomplete : undefined}
            disabled={busy}
            aria-busy={busy || undefined}
            onClick={send}
          >
            {t.send}
          </Button>
        }
      >
        <div className={styles.body}>
          <p className={styles.intro}>{t.intro}</p>

          <h3 id={`${id}-where`} className={styles.label}>
            {t.where}
          </h3>
          <div className={styles.areas} role="group" aria-labelledby={`${id}-where`}>
            {BUG_AREAS.map((area) => (
              <Chip key={area} pressed={draft.area === area} onClick={() => change({ area })}>
                {t.areas[area]}
              </Chip>
            ))}
          </div>

          <FormPart
            labelledBy={`${id}-what`}
            lineId={`${id}-what-line`}
            error={missing ? t.needText : null}
            head={
              <h3 id={`${id}-what`} className={styles.label}>
                {t.what}
              </h3>
            }
          >
            <TextArea
              id={`${id}-text`}
              label={t.what}
              hideLabel
              rows={5}
              maxLength={TEXT_MAX}
              placeholder={t.placeholder}
              value={draft.text}
              required
              aria-invalid={missing || undefined}
              aria-describedby={missing ? `${id}-what-line` : undefined}
              onChange={(event) => change({ text: event.target.value })}
            />
          </FormPart>

          <h3 id={`${id}-severity`} className={styles.label}>
            {t.severity}
          </h3>
          <SegmentedControl
            labelledBy={`${id}-severity`}
            value={draft.severity}
            onChange={(severity) => change({ severity })}
            options={BUG_SEVERITIES.map((value) => ({ value, label: t.severities[value] }))}
          />

          <SwitchRow
            className={styles.screenshot}
            title={t.screenshot}
            description={t.screenshotNote}
            checked={draft.screenshot}
            onChange={(screenshot) => change({ screenshot })}
          />

          {draft.screenshot && shotFailed ? (
            <div className={styles.choose}>
              <p className={styles.chooseText} aria-live="polite">
                {picked ? format(t.chosen, { name: picked.name }) : t.shotFailed}
              </p>
              <RowButton onClick={() => file.current?.click()}>{picked ? t.chooseOther : t.choose}</RowButton>
              <input
                ref={file}
                type="file"
                accept={IMAGE_TYPES.join(",")}
                className={styles.file}
                tabIndex={-1}
                aria-hidden="true"
                onChange={(event) => {
                  pick(event.target.files?.[0]);
                  // The same file can be chosen again after a refusal.
                  event.target.value = "";
                }}
              />
            </div>
          ) : null}

          <p className={styles.note}>{t.note}</p>
        </div>
      </Sheet>
    </>
  );
}
