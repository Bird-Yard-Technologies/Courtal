/*
 * What the website checks before it asks the backend, so most mistakes get their message at once and in
 * the page's language. The backend checks again; its answer wins.
 */

/** The shortest password the API takes for a new account or a new password (`SignUpRequest`). */
export const PASSWORD_MIN = 10;
/** The longest email and password the API takes. */
export const EMAIL_MAX = 254;
export const PASSWORD_MAX = 128;
/** The longest first name the API takes. */
export const FIRST_NAME_MAX = 100;

export type EmailProblem = "missing" | "invalid";
export type PasswordProblem = "missing" | "short";

/** One "@" with something before it and a dot somewhere after it. The backend has the last word. */
const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export function checkEmail(value: string): EmailProblem | null {
  const email = value.trim();
  if (!email) return "missing";
  return EMAIL.test(email) && email.length <= EMAIL_MAX ? null : "invalid";
}

/** `fresh`: a password being chosen, which has a minimum length. Signing in only needs one typed. */
export function checkPassword(value: string, fresh: boolean): PasswordProblem | null {
  if (!value) return "missing";
  return fresh && value.length < PASSWORD_MIN ? "short" : null;
}
