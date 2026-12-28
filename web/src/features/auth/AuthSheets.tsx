"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { showToast } from "@/components/chrome";
import { Button } from "@/components/controls";
import { replaceSheet, Sheet } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { format } from "@/i18n/messages";
import { isShortened, publicName } from "@/lib/public-name";
import { SESSION_EXPIRED, SESSION_PARAM } from "@/lib/session-paths";

import { enterApp, requestPasswordReset, signIn, signInWithGoogle, signUp } from "./auth-api";
import styles from "./auth.module.css";
import { checkForm, errorsFor, type AuthMode, type FormErrors } from "./errors";
import { onGoogleCredential } from "./google";
import { GoogleButton } from "./GoogleButton";
import { SIGN_IN_SHEET, SIGN_UP_SHEET } from "./sheet-names";
import { checkEmail, EMAIL_MAX, FIRST_NAME_MAX, PASSWORD_MAX } from "./validate";

/**
 * Create account and Welcome back (screenshot 02-signup and the prototype's sign-in sheet): Google, or email
 * and password. The prototype's Apple button is left out until there is an Apple developer account.
 * There is no "About you" step (decision D3): a new person lands straight on Home.
 *
 * @param management on the venue calendar: only Welcome back, and only with email and password.
 */
export function AuthSheets({ management = false }: { management?: boolean }) {
  if (management) return <AuthSheet mode="signin" management />;
  return (
    <>
      <AuthSheet mode="signup" />
      <AuthSheet mode="signin" />
    </>
  );
}

function AuthSheet({ mode, management = false }: { mode: AuthMode; management?: boolean }) {
  const messages = useMessages();
  const t = messages.auth;
  const [busy, setBusy] = useState(false);
  const signup = mode === "signup";
  const formId = `auth-${mode}`;

  return (
    <Sheet
      name={signup ? SIGN_UP_SHEET : SIGN_IN_SHEET}
      title={signup ? t.createAccount : t.welcomeBack}
      closeLabel={messages.sheet.close}
      // 90% and 82% in the prototype.
      height={signup ? 90 : 82}
      desktop="dialog"
      footer={
        <Button type="submit" form={formId} fullWidth disabled={busy} aria-busy={busy || undefined}>
          {signup ? t.continue : t.signIn}
        </Button>
      }
    >
      <AuthForm mode={mode} management={management} formId={formId} busy={busy} setBusy={setBusy} />
    </Sheet>
  );
}

/**
 * The email typed in Create account when it turned out to have an account, for Welcome back to start with.
 * Kept here and not in the sheet's address, which must not hold an email.
 */
let handedOver = "";

type AuthFormProps = {
  mode: AuthMode;
  management: boolean;
  formId: string;
  busy: boolean;
  setBusy: (busy: boolean) => void;
};

/** The sheet's content. It is inside the sheet, so it starts empty each time the sheet opens. */
function AuthForm({ mode, management, formId, busy, setBusy }: AuthFormProps) {
  const t = useMessages().auth;
  const language = useLanguage();
  const signup = mode === "signup";
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState(() => (signup ? "" : handedOver));
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const firstNameField = useRef<HTMLInputElement>(null);
  const emailField = useRef<HTMLInputElement>(null);
  const passwordField = useRef<HTMLInputElement>(null);
  // The session ran out and could not be refreshed (/welcome?session=expired): say why the person is
  // here. The sheet only opens in the browser, so the address can be read as it is drawn.
  const [ended] = useState(
    () => !signup && new URLSearchParams(window.location.search).get(SESSION_PARAM) === SESSION_EXPIRED,
  );

  // Only for the sheet opened by "Sign in": the next time it starts empty.
  useEffect(() => {
    handedOver = "";
  }, []);

  // Google's button hands its ID token to whichever sheet is open.
  useEffect(
    () =>
      onGoogleCredential(async (idToken) => {
        setBusy(true);
        const result = await signInWithGoogle(idToken);
        if (result.ok) {
          enterApp({ newUser: result.newUser });
          return;
        }
        setBusy(false);
        showToast(
          result.why === "unavailable"
            ? t.googleUnavailable
            : result.why === "email-not-confirmed"
              ? t.googleNotConfirmed
              : result.why === "too-many"
                ? t.tooMany
                : t.googleFailed,
        );
      }),
    [setBusy, t],
  );

  /** Shows the errors and puts the cursor in the first field that has one. */
  function show(next: FormErrors) {
    setErrors(next);
    if (next.firstName) firstNameField.current?.focus();
    else if (next.email) emailField.current?.focus();
    else if (next.password) passwordField.current?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const found = checkForm(email, password, mode, t, signup ? firstName : undefined);
    if (found.firstName || found.email || found.password) {
      show(found);
      return;
    }
    setErrors({});
    setBusy(true);
    const result = signup
      ? await signUp(firstName, email, password, language)
      : await signIn(email, password);
    if (result.ok) {
      // Stays busy while Home loads.
      enterApp({ newUser: result.newUser });
      return;
    }
    setBusy(false);
    show(errorsFor(result, mode, t));
  }

  /** The email has an account: Welcome back takes this sheet's place, with the email and the page they came for. */
  function signInInstead() {
    handedOver = email;
    replaceSheet(SIGN_IN_SHEET);
  }

  /** The prototype's "Reset link sent": the link goes to the email typed in the field. */
  async function forgot() {
    if (busy) return;
    const problem = checkEmail(email);
    if (problem) {
      show({ email: problem === "missing" ? t.forgotNeedsEmail : t.emailInvalid });
      return;
    }
    setErrors({});
    setBusy(true);
    const result = await requestPasswordReset(email, management ? "management" : undefined);
    setBusy(false);
    if (result.ok) showToast(t.resetSent);
    else if (result.why === "fields") show({ email: t.emailInvalid });
    else setErrors({ form: result.why === "too-many" ? t.tooMany : t.resetFailed });
  }

  return (
    <>
      {ended ? <p className={styles.sessionNote}>{t.sessionEnded}</p> : null}
      {management ? null : (
        <>
          <div className={styles.providers}>
            <GoogleButton
              text={signup ? "continue_with" : "signin_with"}
              label={signup ? t.continueWithGoogle : t.signInWithGoogle}
              onUnavailable={() => showToast(t.googleUnavailable)}
            />
          </div>
          <div className={styles.or}>
            <span className={styles.orLine} />
            {t.or}
            <span className={styles.orLine} />
          </div>
        </>
      )}
      <form
        id={formId}
        className={styles.form}
        data-alone={management || undefined}
        onSubmit={submit}
        noValidate
      >
        <div className={styles.fields}>
          {signup ? (
            <div className={styles.field}>
              <input
                ref={firstNameField}
                className={styles.input}
                type="text"
                name="firstName"
                autoComplete="given-name"
                autoCapitalize="words"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="next"
                maxLength={FIRST_NAME_MAX}
                aria-label={t.firstName}
                placeholder={t.firstName}
                value={firstName}
                onChange={(event) => {
                  setFirstName(event.target.value);
                  if (errors.firstName || errors.form) {
                    setErrors({ ...errors, firstName: undefined, form: undefined });
                  }
                }}
                aria-invalid={errors.firstName ? true : undefined}
                aria-describedby={errors.firstName ? `${formId}-first-name-error` : undefined}
              />
              {errors.firstName ? (
                <p id={`${formId}-first-name-error`} className={styles.fieldError}>
                  {errors.firstName}
                </p>
              ) : isShortened(firstName) ? (
                <p id={`${formId}-first-name-shown`} className={styles.fieldNote} aria-live="polite">
                  {format(t.firstNameShown, { name: publicName(firstName) })}
                </p>
              ) : null}
            </div>
          ) : null}
          <div className={styles.field}>
            <input
              ref={emailField}
              className={styles.input}
              type="email"
              name="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
              maxLength={EMAIL_MAX}
              aria-label={t.email}
              placeholder={t.email}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (errors.email || errors.form) {
                  setErrors({ ...errors, email: undefined, form: undefined, taken: undefined });
                }
              }}
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? `${formId}-email-error` : undefined}
            />
            {errors.email ? (
              <p id={`${formId}-email-error`} className={styles.fieldError}>
                {errors.email}
              </p>
            ) : null}
            {errors.taken ? (
              <button type="button" className={styles.signInInstead} onClick={signInInstead}>
                {t.signIn}
              </button>
            ) : null}
          </div>
          <div className={styles.field}>
            <input
              ref={passwordField}
              className={styles.input}
              type="password"
              name="password"
              autoComplete={signup ? "new-password" : "current-password"}
              enterKeyHint="go"
              maxLength={PASSWORD_MAX}
              aria-label={t.password}
              placeholder={t.password}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (errors.password || errors.form) {
                  setErrors({ ...errors, password: undefined, form: undefined });
                }
              }}
              aria-invalid={errors.password ? true : undefined}
              aria-describedby={errors.password ? `${formId}-password-error` : undefined}
            />
            {errors.password ? (
              <p id={`${formId}-password-error`} className={styles.fieldError}>
                {errors.password}
              </p>
            ) : null}
          </div>
        </div>
        {errors.form ? (
          <p className={styles.formError} role="alert">
            {errors.form}
          </p>
        ) : null}
        {signup ? null : (
          <button type="button" className={styles.forgot} onClick={forgot} disabled={busy}>
            {t.forgot}
          </button>
        )}
      </form>
    </>
  );
}
