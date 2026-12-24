"use client";

import { useId, useState, type FormEvent } from "react";

import { showToast } from "@/components/chrome";
import { Button, RadioGroup, TextArea } from "@/components/controls";
import { closeSheet, Sheet, useSheetParam } from "@/components/sheet";
import { format } from "@/i18n";
import { useMessages } from "@/i18n/client";

import { MAX_REPORT_TEXT, parseReportParam, REASONS, sendReport, type ReportReason } from "./safety-api";
import styles from "./safety.module.css";

/** The sheet's name in the URL: `?sheet=report:player:{userId}`, `report:message:{messageId}` or `report:notes:{gameId}`. */
export const REPORT_SHEET = "report";

/** Who and what is reported, as last seen on the screen that opened the sheet, for its title. */
const seen = new Map<string, { name: string; text?: string }>();

export function rememberReported(param: string, about: { name: string; text?: string }) {
  seen.set(param, about);
}

/**
 * Report a player, a chat message or a game's notes (COURTAL-171 and 214, decision D29 Q2 and Q8): what is wrong, what happened in a few
 * words (needed for "Something else"), and Send. It goes to the team; the player is never told, and no
 * screen shows who reported whom. The sheet then closes with a plain confirmation.
 */
export function ReportSheet() {
  const messages = useMessages();
  const t = messages.safety;
  const id = useId();
  const { param, open } = useSheetParam(REPORT_SHEET);
  const reported = parseReportParam(param);
  const about = param ? seen.get(param) : undefined;
  const name = about?.name ?? "";

  // The form, for the report it was filled in for: another report starts empty.
  const [form, setForm] = useState<{ param: string; reason: ReportReason | null; text: string }>();
  const [error, setError] = useState<"reason" | "text" | null>(null);
  const [busy, setBusy] = useState(false);
  const current = form && form.param === param ? form : { param: param ?? "", reason: null, text: "" };

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy || !reported) return;
    if (!current.reason) {
      setError("reason");
      return;
    }
    if (current.reason === "other" && !current.text.trim()) {
      setError("text");
      document.getElementById(`${id}-text`)?.focus();
      return;
    }
    setError(null);
    setBusy(true);
    const result = await sendReport(reported, current.reason, current.text);
    setBusy(false);
    if (result === "sent") {
      setForm(undefined);
      closeSheet();
      showToast(format(t.sent, { name }));
    } else {
      const gone = reported.kind === "notes" ? t.notesGone : t.messageGone;
      showToast(result === "gone" ? gone : result === "too-many" ? t.tooMany : t.reportFailed);
    }
  }

  const title =
    reported?.kind === "message"
      ? format(t.reportMessage, { name })
      : reported?.kind === "notes"
        ? t.reportNotes
        : format(t.reportPlayer, { name });

  return (
    <Sheet name={REPORT_SHEET} title={title} closeLabel={messages.sheet.close} height={85} desktop="dialog">
      {open && reported ? (
        <form className={styles.form} onSubmit={send} noValidate>
          {about?.text ? <blockquote className={styles.quote}>{about.text}</blockquote> : null}
          <RadioGroup
            legend={t.why}
            name={`${id}-reason`}
            options={REASONS.map((reason) => ({ value: reason, label: t.reasons[reason] }))}
            value={current.reason}
            onChange={(reason) => {
              setForm({ ...current, reason });
              setError(null);
            }}
          />
          {error === "reason" ? (
            <p className={styles.error} role="alert">
              {t.pickReason}
            </p>
          ) : null}
          <TextArea
            id={`${id}-text`}
            label={current.reason === "other" ? t.detailsOther : t.details}
            rows={4}
            maxLength={MAX_REPORT_TEXT}
            value={current.text}
            aria-invalid={error === "text" || undefined}
            aria-describedby={error === "text" ? `${id}-text-error` : undefined}
            onChange={(event) => {
              setForm({ ...current, text: event.target.value });
              if (error === "text") setError(null);
            }}
          />
          {error === "text" ? (
            <p id={`${id}-text-error`} className={styles.error}>
              {t.detailsNeeded}
            </p>
          ) : null}
          <Button type="submit" fullWidth disabled={busy} aria-busy={busy || undefined}>
            {t.send}
          </Button>
        </form>
      ) : null}
    </Sheet>
  );
}
