import { format, type Messages } from "@/i18n";

import type { AuthFailure } from "./auth-api";
import { checkEmail, checkPassword, PASSWORD_MIN } from "./validate";

/** What the form shows: a line under a field, or one under both for what is not about a field. */
export type FormErrors = {
  firstName?: string;
  email?: string;
  password?: string;
  form?: string;
  /** The email has an account: the form offers to sign in with it (COURTAL-384). */
  taken?: boolean;
};

type Texts = Messages["auth"];

/** `signup` chooses a password, so it has a minimum length; `signin` only needs one typed. */
export type AuthMode = "signup" | "signin";

/** The website's own checks, before anything is sent. `firstName` is only asked for a new account. */
export function checkForm(
  email: string,
  password: string,
  mode: AuthMode,
  t: Texts,
  firstName?: string,
): FormErrors {
  const errors: FormErrors = {};
  if (firstName !== undefined && !firstName.trim()) errors.firstName = t.firstNameMissing;
  const emailProblem = checkEmail(email);
  if (emailProblem) errors.email = emailProblem === "missing" ? t.emailMissing : t.emailInvalid;
  const passwordProblem = checkPassword(password, mode === "signup");
  if (passwordProblem) {
    errors.password = mode === "signup" ? format(t.passwordShort, { n: PASSWORD_MIN }) : t.passwordMissing;
  }
  return errors;
}

/**
 * The backend's answer, as a line next to the field it is about. The backend's own messages are in English
 * only, so the website uses its own texts: a password the backend refuses after the length check passed is
 * one that is too easy to guess.
 */
export function errorsFor(failure: AuthFailure, mode: AuthMode, t: Texts): FormErrors {
  switch (failure.why) {
    case "fields": {
      const errors: FormErrors = {};
      if (failure.fields.firstName) errors.firstName = t.firstNameInvalid;
      if (failure.fields.email) errors.email = t.emailInvalid;
      if (failure.fields.password) errors.password = mode === "signup" ? t.passwordWeak : t.wrong;
      return errors;
    }
    case "email-taken":
      return { email: t.emailTaken, taken: true };
    case "wrong":
      return { password: t.wrong };
    case "too-many":
      return { form: t.tooMany };
    default:
      return { form: t.failed };
  }
}
