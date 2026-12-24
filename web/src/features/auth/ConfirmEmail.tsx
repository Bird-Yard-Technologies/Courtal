"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { Button, buttonClassName } from "@/components/controls";
import { useMessages } from "@/i18n/client";

import { confirmEmail, sendEmailConfirmation, type ConfirmEmailResult } from "./auth-api";
import styles from "./auth.module.css";
import { SIGN_IN_SHEET } from "./sheet-names";

const never = () => () => {};

/** The token from the emailed link, /confirm-email?token=... `null` until the page is in the browser. */
function useToken(): string | null {
  return useSyncExternalStore(
    never,
    () => new URLSearchParams(window.location.search).get("token") ?? "",
    () => null,
  );
}

/**
 * The page the confirmation email links to (COURTAL-168): it confirms the email as it opens, then says
 * so. A link already used says that too, and one whose new address another account took meanwhile. An expired link offers "Send the link again", which needs the
 * person to be signed in; signed out, it says to sign in and send it from Profile.
 */
export function ConfirmEmail() {
  const messages = useMessages();
  const t = messages.confirmEmail;
  const token = useToken();
  const [result, setResult] = useState<ConfirmEmailResult>();
  const [note, setNote] = useState<{ text: string; signIn?: boolean }>();
  const [sending, setSending] = useState(false);
  const asked = useRef(false);

  useEffect(() => {
    // Once: the link works only once, so the second render of development mode must not use it up.
    if (!token || asked.current) return;
    asked.current = true;
    void confirmEmail(token).then(setResult);
  }, [token]);

  const view = token === "" ? "expired" : result;

  async function sendAgain() {
    if (sending) return;
    setSending(true);
    const sent = await sendEmailConfirmation();
    setSending(false);
    setNote(
      sent === "sent"
        ? { text: t.sentPlain }
        : sent === "signed-out"
          ? { text: t.signInFirst, signIn: true }
          : { text: sent === "too-many" ? t.tooMany : t.failed },
    );
  }

  if (!view) {
    return (
      <p className={styles.resetMessage} role="status" aria-busy="true">
        {t.working}
      </p>
    );
  }

  if (view === "expired" || view === "failed" || view === "too-many") {
    return (
      <div className={styles.form}>
        <p className={styles.resetMessage} role="status">
          {view === "expired" ? t.expired : view === "too-many" ? t.tooMany : t.failed}
        </p>
        {view === "expired" ? (
          <Button
            fullWidth
            disabled={sending}
            aria-busy={sending || undefined}
            onClick={() => void sendAgain()}
          >
            {t.sendAgain}
          </Button>
        ) : null}
        {note ? (
          <p className={styles.note} role="status">
            {note.text}
          </p>
        ) : null}
        {note?.signIn ? (
          // A plain link: the page loads afresh, and the Sign in sheet opens from its address.
          <a
            className={buttonClassName({ variant: "dark", fullWidth: true })}
            href={`/welcome?sheet=${SIGN_IN_SHEET}&next=%2Fprofile`}
          >
            {messages.auth.signIn}
          </a>
        ) : null}
      </div>
    );
  }

  return (
    <div className={styles.form}>
      <p className={styles.resetMessage} role="status">
        {view === "confirmed" ? t.done : view === "taken" ? t.taken : t.used}
      </p>
      <Link className={buttonClassName({ fullWidth: true })} href="/">
        {t.open}
      </Link>
    </div>
  );
}
