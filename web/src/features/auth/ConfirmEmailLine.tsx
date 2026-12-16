"use client";

import { useState } from "react";

import { showToast } from "@/components/chrome";
import { format } from "@/i18n";
import { useMessages } from "@/i18n/client";

import { sendEmailConfirmation } from "./auth-api";
import styles from "./auth.module.css";

/**
 * The one line on Profile while the email is not confirmed (COURTAL-168): notification emails start once
 * it is, with "Send the link again".
 */
export function ConfirmEmailLine({ email }: { email: string }) {
  const t = useMessages().confirmEmail;
  const [busy, setBusy] = useState(false);

  async function send() {
    if (busy) return;
    setBusy(true);
    const sent = await sendEmailConfirmation();
    setBusy(false);
    showToast(sent === "sent" ? format(t.sent, { email }) : sent === "too-many" ? t.tooMany : t.failed);
  }

  return (
    <p className={styles.confirmLine}>
      <span className={styles.confirmText}>{format(t.profileLine, { email })}</span>
      <button
        type="button"
        className={styles.confirmSend}
        disabled={busy}
        aria-busy={busy || undefined}
        onClick={() => void send()}
      >
        {t.sendAgain}
      </button>
    </p>
  );
}
