"use client";

import { useId, useRef, useState, type FormEvent, type InputHTMLAttributes, type RefObject } from "react";

import { showToast } from "@/components/chrome";
import { Button, SegmentedControl, TextInput } from "@/components/controls";
import { closeSheet, openSheet, Sheet } from "@/components/sheet";
import { checkEmail, checkPassword, EMAIL_MAX, PASSWORD_MAX, PASSWORD_MIN } from "@/features/auth/validate";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { chooseLanguage } from "@/lib/chosen-language";
import type { Language } from "@/lib/language";
import { useMe, type Me } from "@/lib/me";

import { changeEmail, setPassword } from "./account-api";
import styles from "./account.module.css";
import { ACCOUNT_SHEET, EMAIL_SHEET, PASSWORD_SHEET } from "./sheet-names";

/** Whether the account has a password (`Me.signInMethods`). One made with Google has none until it is set. */
const hasPassword = (me: Me) => me.signInMethods.includes("email");

function useReadyMe(): Me | undefined {
  const state = useMe();
  return state.status === "ready" ? state.me : undefined;
}

/**
 * The Account sheet (COURTAL-201), from Profile's settings: the email, the password, how you sign in and the
 * language.
 * Changing the email or the password opens on top of it.
 */
export function AccountSheets() {
  const messages = useMessages();
  const t = messages.account;
  const me = useReadyMe();
  const close = messages.sheet.close;
  const passwordTitle = me && !hasPassword(me) ? t.setPassword : t.changePassword;
  return (
    <>
      <Sheet name={ACCOUNT_SHEET} title={t.title} closeLabel={close} height={72} desktop="dialog">
        {me ? <Account me={me} /> : null}
      </Sheet>
      {/* Drawn only while open, so what was typed is gone once they close. */}
      <Sheet name={EMAIL_SHEET} title={t.changeEmail} closeLabel={close} height={72} desktop="dialog">
        {() => (me ? <EmailForm me={me} /> : null)}
      </Sheet>
      <Sheet name={PASSWORD_SHEET} title={passwordTitle} closeLabel={close} height={72} desktop="dialog">
        {() => (me ? <PasswordForm me={me} /> : null)}
      </Sheet>
    </>
  );
}

function Account({ me }: { me: Me }) {
  const t = useMessages().account;
  const methodsId = useId();
  const methods = { email: t.methodEmail, google: t.methodGoogle, apple: t.methodApple };
  return (
    <div className={styles.account}>
      <div className={styles.group}>
        <button type="button" className={styles.row} onClick={() => openSheet(EMAIL_SHEET)}>
          <span className={styles.text}>
            <span>{t.email}</span> <span className={styles.value}>{me.email}</span>
          </span>
          <Chevron />
        </button>
        <button type="button" className={styles.row} onClick={() => openSheet(PASSWORD_SHEET)}>
          <span className={styles.text}>
            <span>{t.password}</span>{" "}
            <span className={styles.value}>{hasPassword(me) ? t.changePassword : t.setPassword}</span>
          </span>
          <Chevron />
        </button>
      </div>
      <h3 id={methodsId} className={styles.heading}>
        {t.methods}
      </h3>
      <ul className={styles.group} aria-labelledby={methodsId}>
        {me.signInMethods.map((method) => (
          <li key={method} className={styles.method}>
            {methods[method]}
          </li>
        ))}
      </ul>
      <LanguageRow byHand={me.languageSetByHand} />
    </div>
  );
}

/** Each language in its own words, so it is found in a page one cannot read. */
const LANGUAGE_NAMES: { value: Language; label: string }[] = [
  { value: "ro", label: "Română" },
  { value: "en", label: "English" },
];

/**
 * The language, picked by hand (COURTAL-196). The page loads again in it, with this sheet still open. From
 * then on it wins over the browser's, on every device and in emails and notifications.
 */
function LanguageRow({ byHand }: { byHand: boolean }) {
  const t = useMessages().account;
  const shown = useLanguage();
  const id = useId();
  const [picked, setPicked] = useState<Language | null>(null);

  async function pick(language: Language) {
    // The language on screen can be picked too, so that it stays when the browser's changes.
    if (picked || (byHand && language === shown)) return;
    setPicked(language);
    if (await chooseLanguage(language)) return;
    setPicked(null);
    showToast(t.languageFailed);
  }

  return (
    <>
      <h3 id={id} className={styles.heading}>
        {t.language}
      </h3>
      <SegmentedControl<Language>
        labelledBy={id}
        className={styles.languages}
        options={LANGUAGE_NAMES}
        value={picked ?? shown}
        onChange={(language) => void pick(language)}
      />
    </>
  );
}

function Chevron() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className={styles.chevron}>
      <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/** A field with what is wrong with it below, in red. */
function Field({
  label,
  error,
  note,
  field,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "children"> & {
  label: string;
  error?: string;
  note?: string;
  field?: RefObject<HTMLDivElement | null>;
}) {
  const id = useId();
  return (
    <div ref={field} className={styles.field}>
      <TextInput
        label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || note ? `${id}-line` : undefined}
        {...rest}
      />
      {error || note ? (
        <p id={`${id}-line`} className={error ? styles.error : styles.note}>
          {error ?? note}
        </p>
      ) : null}
    </div>
  );
}

const focusIn = (field: RefObject<HTMLDivElement | null>) => field.current?.querySelector("input")?.focus();

/** Asks for a link to the new address. The account keeps its old email until the link is opened. */
function EmailForm({ me }: { me: Me }) {
  const messages = useMessages();
  const t = messages.account;
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string>();
  const field = useRef<HTMLDivElement>(null);

  function refuse(text: string) {
    setError(text);
    focusIn(field);
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const typed = email.trim();
    const problem = checkEmail(typed);
    if (problem) {
      refuse(problem === "missing" ? messages.auth.emailMissing : messages.auth.emailInvalid);
      return;
    }
    if (typed.toLowerCase() === me.email.toLowerCase()) {
      refuse(t.sameEmail);
      return;
    }
    setBusy(true);
    const result = await changeEmail(typed);
    setBusy(false);
    if (result === "sent") setSentTo(typed);
    else if (result === "invalid") refuse(messages.auth.emailInvalid);
    else if (result === "taken") refuse(t.emailTaken);
    else refuse(result === "too-many" ? messages.confirmEmail.tooMany : messages.auth.failed);
  }

  if (sentTo) {
    return (
      <div className={styles.form}>
        <p className={styles.sent} role="status">
          {format(t.emailSent, { email: sentTo, old: me.email })}
        </p>
        <Button fullWidth onClick={closeSheet}>
          {t.done}
        </Button>
      </div>
    );
  }
  return (
    <form className={styles.form} onSubmit={send} noValidate>
      <Field
        field={field}
        label={t.newEmail}
        type="email"
        name="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="send"
        maxLength={EMAIL_MAX}
        value={email}
        note={format(t.emailNote, { old: me.email })}
        error={error}
        onChange={(event) => {
          setEmail(event.target.value);
          setError(undefined);
        }}
      />
      <Button type="submit" fullWidth disabled={busy} aria-busy={busy || undefined}>
        {t.sendLink}
      </Button>
    </form>
  );
}

/** Changes the password with the current one, or sets one for an account made with Google. */
function PasswordForm({ me }: { me: Me }) {
  const messages = useMessages();
  const t = messages.account;
  // As the form opened: setting a first password gives the account one while the form is still closing.
  const [changing] = useState(() => hasPassword(me));
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [errors, setErrors] = useState<{ current?: string; next?: string }>({});
  const [busy, setBusy] = useState(false);
  const currentField = useRef<HTMLDivElement>(null);
  const nextField = useRef<HTMLDivElement>(null);

  function refuse(found: { current?: string; next?: string }) {
    setErrors(found);
    focusIn(found.current ? currentField : nextField);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const found = {
      current: changing && checkPassword(current, false) ? t.currentMissing : undefined,
      next: checkPassword(next, true) ? format(messages.auth.passwordShort, { n: PASSWORD_MIN }) : undefined,
    };
    if (found.current || found.next) {
      refuse(found);
      return;
    }
    setBusy(true);
    const result = await setPassword({ current: changing ? current : undefined, next });
    setBusy(false);
    if (result === "done") {
      showToast(changing ? t.passwordChanged : t.passwordSet);
      closeSheet();
    } else if (result === "wrong") refuse({ current: t.currentWrong });
    else if (result === "weak") refuse({ next: messages.auth.passwordWeak });
    else refuse({ next: result === "too-many" ? messages.auth.tooMany : messages.auth.failed });
  }

  return (
    <form className={styles.form} onSubmit={save} noValidate>
      {/* Tells a password manager whose password this is. */}
      <input type="text" name="username" autoComplete="username" value={me.email} readOnly hidden />
      {changing ? (
        <Field
          field={currentField}
          label={t.currentPassword}
          type="password"
          name="current-password"
          autoComplete="current-password"
          maxLength={PASSWORD_MAX}
          value={current}
          error={errors.current}
          onChange={(event) => {
            setCurrent(event.target.value);
            setErrors({ ...errors, current: undefined });
          }}
        />
      ) : null}
      <Field
        field={nextField}
        label={messages.resetPassword.field}
        type="password"
        name="new-password"
        autoComplete="new-password"
        maxLength={PASSWORD_MAX}
        value={next}
        note={format(messages.resetPassword.note, { n: PASSWORD_MIN })}
        error={errors.next}
        onChange={(event) => {
          setNext(event.target.value);
          setErrors({ ...errors, next: undefined });
        }}
      />
      <p className={styles.note}>{t.passwordNote}</p>
      <Button type="submit" fullWidth disabled={busy} aria-busy={busy || undefined}>
        {messages.resetPassword.save}
      </Button>
    </form>
  );
}
