"use client";

import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";

import { Button, buttonClassName } from "@/components/controls";
import { format } from "@/i18n";
import { useMessages } from "@/i18n/client";

import { confirmPasswordReset } from "./auth-api";
import styles from "./auth.module.css";
import { SIGN_IN_SHEET } from "./sheet-names";
import { checkPassword, PASSWORD_MAX, PASSWORD_MIN } from "./validate";

const never = () => () => {};

/** The token from the emailed link, /reset-password?token=... `null` until the page is in the browser. */
function useToken(): string | null {
  return useSyncExternalStore(
    never,
    () => new URLSearchParams(window.location.search).get("token") ?? "",
    () => null,
  );
}

/**
 * The page the password reset email links to: choose a new password. A link that is used, expired or
 * incomplete says so and leads back to Sign in, where Forgot password sends a new one.
 */
export function ResetPasswordForm() {
  const messages = useMessages();
  const t = messages.resetPassword;
  const token = useToken();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<"done" | "expired">();
  const field = useRef<HTMLInputElement>(null);
  const view = outcome ?? (token === "" ? "expired" : "form");

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || !token) return;
    if (checkPassword(password, true)) {
      setError(format(messages.auth.passwordShort, { n: PASSWORD_MIN }));
      field.current?.focus();
      return;
    }
    setError(undefined);
    setBusy(true);
    const result = await confirmPasswordReset(token, password);
    setBusy(false);
    if (result.ok) setOutcome("done");
    else if (result.why === "invalid-token") setOutcome("expired");
    else {
      setError(
        result.why === "fields"
          ? messages.auth.passwordWeak
          : result.why === "too-many"
            ? messages.auth.tooMany
            : messages.auth.failed,
      );
      field.current?.focus();
    }
  }

  if (view !== "form") {
    return (
      <div className={styles.form}>
        <p className={styles.resetMessage} role="status">
          {view === "done" ? t.done : t.expired}
        </p>
        {/* A plain link: the page loads afresh, and the Sign in sheet opens from its address. */}
        <a className={buttonClassName({ fullWidth: true })} href={`/welcome?sheet=${SIGN_IN_SHEET}`}>
          {messages.auth.signIn}
        </a>
      </div>
    );
  }

  return (
    <form className={styles.form} onSubmit={save} noValidate>
      <div className={styles.fields}>
        <div className={styles.field}>
          <input
            ref={field}
            className={styles.input}
            type="password"
            name="new-password"
            autoComplete="new-password"
            enterKeyHint="done"
            maxLength={PASSWORD_MAX}
            aria-label={t.field}
            placeholder={t.field}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setError(undefined);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "reset-password-error" : "reset-password-note"}
          />
          {error ? (
            <p id="reset-password-error" className={styles.fieldError}>
              {error}
            </p>
          ) : null}
        </div>
      </div>
      {error ? null : (
        <p id="reset-password-note" className={styles.note}>
          {format(t.note, { n: PASSWORD_MIN })}
        </p>
      )}
      <Button type="submit" fullWidth disabled={busy || token === null} aria-busy={busy || undefined}>
        {t.save}
      </Button>
    </form>
  );
}
