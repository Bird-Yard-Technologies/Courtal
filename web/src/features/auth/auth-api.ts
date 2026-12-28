import { browserApi, csrfHeaders } from "@/lib/api/browser";
import type { ApiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import type { Language } from "@/lib/language";
import { keepLanguage } from "@/lib/chosen-language";
import { navigation, noteSession } from "@/lib/session";
import { NEXT_PARAM, safeNext } from "@/lib/session-paths";
import { PLACE_SHEET } from "@/features/place/place";

type Problem = components["schemas"]["Problem"];

/**
 * Why a sign-in call did not work:
 * - fields: the backend refused the name, the email or the password (400), named in `fields`;
 * - email-taken: an account with this email exists (409 on sign-up);
 * - wrong: the email and password match no account (401 on sign-in);
 * - invalid-token: Google's token or the reset link was refused (401);
 * - too-many: too many attempts (429);
 * - unavailable: this way of signing in is not set up on the backend (501);
 * - failed: anything else, an unreachable backend included.
 */
export type AuthFailure =
  | { why: "fields"; fields: { firstName?: true; email: boolean; password: boolean } }
  | {
      why:
        | "email-taken"
        | "email-not-confirmed"
        | "wrong"
        | "invalid-token"
        | "too-many"
        | "unavailable"
        | "failed";
    };

/** `newUser`: the call created the account, so Home asks for the player's place (COURTAL-140). */
export type AuthResult = { ok: true; newUser?: boolean } | ({ ok: false } & AuthFailure);

const PROBLEM = "https://courtal.app/problems/";

/** Reads a problem+json answer into a failure. `tokenCall`: a 401 means the token, not the password. */
export function failureOf(status: number, problem: Problem | undefined, tokenCall = false): AuthFailure {
  const kind = problem?.type?.startsWith(PROBLEM) ? problem.type.slice(PROBLEM.length) : "";
  if (status === 400 || kind === "validation") {
    const named = (problem?.errors ?? []).map((error) => error.field);
    const email = named.includes("email");
    const password = named.includes("password") || named.includes("newPassword");
    if (fields.includes("firstName")) return { why: "fields", fields: { firstName: true, email, password } };
    return email || password ? { why: "fields", fields: { email, password } } : { why: "failed" };
  }
  // Google sign-in to an account whose email was never confirmed (decision D29, Q1).
  if (status === 409 && kind === "email-not-confirmed") return { why: "email-not-confirmed" };
  if (status === 409) return { why: "email-taken" };
  if (status === 401) return { why: tokenCall || kind === "invalid-token" ? "invalid-token" : "wrong" };
  if (status === 429) return { why: "too-many" };
  if (status === 501) return { why: "unavailable" };
  return { why: "failed" };
}

type Answer = { data?: unknown; error?: unknown; response: Response };

async function run(
  api: ApiClient,
  call: (headers: Record<string, string>) => Promise<Answer>,
  tokenCall = false,
): Promise<AuthResult> {
  try {
    const { error, response } = await call(await csrfHeaders(api));
    if (response.ok) return { ok: true };
    return { ok: false, ...failureOf(response.status, error as Problem | undefined, tokenCall) };
  } catch {
    return { ok: false, why: "failed" };
  }
}

/** A call that signs the person in: its answer says until when the new session's access token works. */
async function open(
  api: ApiClient,
  call: (headers: Record<string, string>) => Promise<Answer>,
  tokenCall = false,
): Promise<AuthResult> {
  let newUser = false;
  const result = await run(
    api,
    async (headers) => {
      const answer = await call(headers);
      if (answer.response.ok) {
        const session = answer.data as components["schemas"]["Session"] | undefined;
        noteSession(session?.accessTokenExpiresAt, answer.response);
        // A language picked by hand, perhaps on another device: the first page opens in it.
        if (session?.user) keepLanguage(session.user);
        newUser = session?.newUser === true;
      }
      return answer;
    },
    tokenCall,
  );
  return result.ok && newUser ? { ok: true, newUser } : result;
}

/** Creates an account with email and password and signs in. The backend sets the session cookies. */
export function signUp(
  firstName: string,
  email: string,
  password: string,
  language: Language,
  api: ApiClient = browserApi(),
): Promise<AuthResult> {
  return open(api, (headers) =>
    api.POST("/api/v1/auth/sign-up", {
      body: { firstName: firstName.trim(), email: email.trim(), password, language },
      headers,
    }),
  );
}

export function signIn(email: string, password: string, api: ApiClient = browserApi()): Promise<AuthResult> {
  return open(api, (headers) =>
    api.POST("/api/v1/auth/sign-in", { body: { email: email.trim(), password }, headers }),
  );
}

/** Signs in, or creates the account, with the ID token from Google's button. */
export function signInWithGoogle(idToken: string, api: ApiClient = browserApi()): Promise<AuthResult> {
  return open(api, (headers) => api.POST("/api/v1/auth/google", { body: { idToken }, headers }), true);
}

/**
 * Asks for a reset link. The backend answers the same whether or not the email has an account.
 *
 * @param site "management" for a link that opens the venue calendar's address. Courtal's own when left out.
 */
export function requestPasswordReset(
  email: string,
  site?: "management",
  api: ApiClient = browserApi(),
): Promise<AuthResult> {
  return run(api, (headers) =>
    api.POST("/api/v1/auth/password-reset", { body: { email: email.trim(), site }, headers }),
  );
}

/** Sets a new password with the token from the emailed link. */
export function confirmPasswordReset(
  token: string,
  newPassword: string,
  api: ApiClient = browserApi(),
): Promise<AuthResult> {
  return run(
    api,
    (headers) => api.POST("/api/v1/auth/password-reset/confirm", { body: { token, newPassword }, headers }),
    true,
  );
}

/** Ends the session in the backend, which clears its cookies. Returns false when it could not. */
export async function signOut(api: ApiClient = browserApi()): Promise<boolean> {
  try {
    const { response } = await api.POST("/api/v1/auth/sign-out", { headers: await csrfHeaders(api) });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Where a person lands once signed in or signed up: the page they came for, which Welcome's address
 * remembers (/welcome?next=%2Fgames), or else Home (decision D3, no "About you" step). It loads the page
 * afresh, so every screen starts from the new session, and it takes the sign-in sheet's place in the
 * history, so Back does not reopen it.
 *
 * A new account landing on Home finds "Your place" open over it, to set the place from the location or a
 * search (decision D5, COURTAL-140). A page it came for, such as an invite, opens as it is.
 */
export function enterApp({ newUser = false }: { newUser?: boolean } = {}) {
  const next = safeNext(new URLSearchParams(window.location.search).get(NEXT_PARAM));
  navigation.go(next ?? (newUser ? `/?sheet=${PLACE_SHEET}` : "/"));
}

/** How confirming an email went (COURTAL-168). */
export type ConfirmEmailResult = "confirmed" | "used" | "taken" | "expired" | "too-many" | "failed";

/**
 * Confirms the email with the token from the emailed link. It needs no session: the link may be opened in
 * another browser than the one used to sign up.
 */
export async function confirmEmail(
  token: string,
  api: ApiClient = browserApi(),
): Promise<ConfirmEmailResult> {
  try {
    const { error, response } = await api.POST("/api/v1/auth/email-confirmation/confirm", {
      body: { token },
      headers: await csrfHeaders(api),
    });
    if (response.ok) return "confirmed";
    if (response.status === 409) {
      // A link to a new email (COURTAL-201) whose address another account took after it was sent.
      return (error as Problem | undefined)?.type === `${PROBLEM}email-taken` ? "taken" : "used";
    }
    // 410: older than an hour, never sent, or sent to an address the account no longer has. 400: no token.
    if (response.status === 410 || response.status === 400) return "expired";
    if (response.status === 429) return "too-many";
    return "failed";
  } catch {
    return "failed";
  }
}

/** How asking for a new confirmation link went. */
export type SendLinkResult = "sent" | "signed-out" | "too-many" | "failed";

/** "Send the link again": a new link to the signed-in person's email. Nothing is sent when it is confirmed. */
export async function sendEmailConfirmation(api: ApiClient = browserApi()): Promise<SendLinkResult> {
  try {
    const { response } = await api.POST("/api/v1/auth/email-confirmation", {
      headers: await csrfHeaders(api),
    });
    if (response.ok) return "sent";
    if (response.status === 401) return "signed-out";
    if (response.status === 429) return "too-many";
    return "failed";
  } catch {
    return "failed";
  }
}
