import { afterEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "@/lib/api/client";
import { forgetSession, navigation, signedInHint } from "@/lib/session";

import {
  confirmEmail,
  confirmPasswordReset,
  enterApp,
  failureOf,
  requestPasswordReset,
  signIn,
  signInWithGoogle,
  sendEmailConfirmation,
  signUp,
} from "./auth-api";

type Call = { path: string; method: string; body: unknown; csrf: string | null };

/** A backend that answers every call the same way, and remembers what it was asked. */
function backend(status: number, body?: unknown) {
  const calls: Call[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const text = await request.text();
    calls.push({
      path: new URL(request.url).pathname,
      method: request.method,
      body: text ? JSON.parse(text) : undefined,
      csrf: request.headers.get("X-XSRF-TOKEN"),
    });
    return new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { "Content-Type": status < 300 ? "application/json" : "application/problem+json" },
    });
  });
  return { api: createApiClient("http://api.test", fetch), calls };
}

const problem = (type: string, status: number, extra: object = {}) => ({
  type: `https://courtal.app/problems/${type}`,
  title: type,
  status,
  ...extra,
});

describe("sign-in calls", () => {
  afterEach(() => {
    document.cookie = "XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
  });

  it("signs up with the trimmed email, the password as typed, the language and the CSRF token", async () => {
    document.cookie = "XSRF-TOKEN=token-1; path=/";
    const { api, calls } = backend(201, { newUser: true });
    // A new account: Home asks for the place (COURTAL-140).
    expect(await signUp(" Ana ", "  ana@example.com ", " correct horse ", "ro", api)).toEqual({
      ok: true,
      newUser: true,
    });
    expect(calls).toEqual([
      {
        path: "/api/v1/auth/sign-up",
        method: "POST",
        body: { firstName: "Ana", email: "ana@example.com", password: " correct horse ", language: "ro" },
        csrf: "token-1",
      },
    ]);
  });

  it("signs in", async () => {
    document.cookie = "XSRF-TOKEN=token-1; path=/";
    const { api, calls } = backend(200, { newUser: false });
    expect(await signIn("ana@example.com", "correct-horse-battery", api)).toEqual({ ok: true });
    expect(calls[0]).toMatchObject({
      path: "/api/v1/auth/sign-in",
      body: { email: "ana@example.com", password: "correct-horse-battery" },
    });
  });

  it("sends Google's ID token", async () => {
    document.cookie = "XSRF-TOKEN=token-1; path=/";
    const { api, calls } = backend(200, { newUser: true });
    expect(await signInWithGoogle("id-token", api)).toEqual({ ok: true, newUser: true });
    expect(calls[0]).toMatchObject({ path: "/api/v1/auth/google", body: { idToken: "id-token" } });
  });

  it("asks for a reset link and sets the new password", async () => {
    document.cookie = "XSRF-TOKEN=token-1; path=/";
    const asked = backend(202);
    expect(await requestPasswordReset(" ana@example.com", undefined, asked.api)).toEqual({ ok: true });
    expect(asked.calls[0]).toMatchObject({
      path: "/api/v1/auth/password-reset",
      body: { email: "ana@example.com" },
    });

    const set = backend(204);
    expect(await confirmPasswordReset("pr_1", "a-new-long-password", set.api)).toEqual({ ok: true });
    expect(set.calls[0]).toMatchObject({
      path: "/api/v1/auth/password-reset/confirm",
      body: { token: "pr_1", newPassword: "a-new-long-password" },
    });
  });

  it("tells the failures apart", async () => {
    document.cookie = "XSRF-TOKEN=token-1; path=/";
    const taken = backend(409, problem("email-taken", 409));
    expect(await signUp("Ana", "ana@example.com", "correct-horse-battery", "en", taken.api)).toEqual({
      ok: false,
      why: "email-taken",
    });
    const wrong = backend(401, problem("invalid-credentials", 401));
    expect(await signIn("ana@example.com", "nope", wrong.api)).toEqual({ ok: false, why: "wrong" });
    const refused = backend(401, problem("invalid-token", 401));
    expect(await signInWithGoogle("old", refused.api)).toEqual({ ok: false, why: "invalid-token" });
    const notSetUp = backend(501, problem("not-implemented", 501));
    expect(await signInWithGoogle("id-token", notSetUp.api)).toEqual({ ok: false, why: "unavailable" });
  });

  it("never throws when the backend cannot be reached", async () => {
    const api = createApiClient("http://api.test", async () => {
      throw new TypeError("offline");
    });
    expect(await signIn("ana@example.com", "correct-horse-battery", api)).toEqual({
      ok: false,
      why: "failed",
    });
  });
});

describe("failureOf", () => {
  it("names the fields a validation problem lists", () => {
    const body = problem("validation", 400, {
      errors: [{ field: "password", message: "This password is too easy to guess. Choose another one." }],
    });
    expect(failureOf(400, body)).toEqual({ why: "fields", fields: { email: false, password: true } });
    const reset = problem("validation", 400, { errors: [{ field: "newPassword", message: "Too short." }] });
    const name = { ...body, errors: [{ field: "firstName", message: "Leave it out." }] };
    expect(failureOf(400, name)).toEqual({
      why: "fields",
      fields: { firstName: true, email: false, password: false },
    });
    expect(failureOf(400, reset, true)).toEqual({ why: "fields", fields: { email: false, password: true } });
  });

  it("is a plain failure when a validation problem names no field of the form", () => {
    expect(
      failureOf(400, problem("validation", 400, { errors: [{ field: "language", message: "?" }] })),
    ).toEqual({ why: "failed" });
    expect(failureOf(400, undefined)).toEqual({ why: "failed" });
  });

  it("reads the other statuses", () => {
    expect(failureOf(429, problem("too-many-requests", 429))).toEqual({ why: "too-many" });
    expect(failureOf(401, undefined, true)).toEqual({ why: "invalid-token" });
    expect(failureOf(401, undefined)).toEqual({ why: "wrong" });
    expect(failureOf(500, undefined)).toEqual({ why: "failed" });
    expect(failureOf(403, undefined)).toEqual({ why: "failed" });
  });
});

describe("email confirmation (COURTAL-168)", () => {
  it("refuses Google sign-in to an account whose email was never confirmed (decision D29, Q1)", () => {
    expect(failureOf(409, problem("email-not-confirmed", 409))).toEqual({ why: "email-not-confirmed" });
    expect(failureOf(409, problem("email-taken", 409))).toEqual({ why: "email-taken" });
  });

  it("confirms with the token from the link, with the CSRF token", async () => {
    const { api, calls } = backend(204);
    expect(await confirmEmail("ec_1", api)).toBe("confirmed");
    expect(calls.at(-1)).toMatchObject({
      path: "/api/v1/auth/email-confirmation/confirm",
      method: "POST",
      body: { token: "ec_1" },
    });
  });

  it("tells a used link from an expired one", async () => {
    expect(await confirmEmail("ec_1", backend(409, problem("confirmation-link-used", 409)).api)).toBe("used");
    expect(await confirmEmail("ec_1", backend(410, problem("confirmation-link-expired", 410)).api)).toBe(
      "expired",
    );
    expect(await confirmEmail("ec_1", backend(429, problem("too-many-requests", 429)).api)).toBe("too-many");
    expect(await confirmEmail("ec_1", backend(500).api)).toBe("failed");
  });

  it("sends the link again, and says when signing in is needed first", async () => {
    const sent = backend(202);
    expect(await sendEmailConfirmation(sent.api)).toBe("sent");
    expect(sent.calls.at(-1)).toMatchObject({ path: "/api/v1/auth/email-confirmation", method: "POST" });
    expect(await sendEmailConfirmation(backend(401, problem("unauthorized", 401)).api)).toBe("signed-out");
    expect(await sendEmailConfirmation(backend(429, problem("too-many-requests", 429)).api)).toBe("too-many");
  });
});

describe("a new session", () => {
  afterEach(() => {
    forgetSession();
    vi.restoreAllMocks();
    window.history.replaceState(null, "", "/");
  });

  const SESSION = { user: {}, newUser: false, accessTokenExpiresAt: "2099-01-01T00:00:00Z" };

  it("marks the browser as signed in, however the person signed in", async () => {
    for (const call of [
      (api: ReturnType<typeof backend>["api"]) => signIn("ana@example.com", "correct-horse", api),
      (api: ReturnType<typeof backend>["api"]) =>
        signUp("Ana", "ana@example.com", "correct-horse", "en", api),
      (api: ReturnType<typeof backend>["api"]) => signInWithGoogle("id-token", api),
    ]) {
      forgetSession();
      expect((await call(backend(200, SESSION).api)).ok).toBe(true);
      expect(signedInHint()).toBe(true);
    }
  });

  it("is not noted when signing in did not work, or for a reset link", async () => {
    await signIn("ana@example.com", "wrong-password", backend(401, problem("invalid-credentials", 401)).api);
    await requestPasswordReset("ana@example.com", undefined, backend(202).api);
    expect(signedInHint()).toBe(false);
  });

  it("opens the page the person came for, or Home", () => {
    const go = vi.spyOn(navigation, "go").mockImplementation(() => {});
    window.history.replaceState(null, "", "/welcome?next=%2Fgames%3Fsheet%3Dgame%3A42&sheet=signin");
    enterApp();
    window.history.replaceState(null, "", "/welcome?sheet=signup");
    enterApp();
    expect(go.mock.calls).toEqual([["/games?sheet=game:42"], ["/"]]);
  });

  it("opens Your place over Home for a new account, but not over a page it came for", () => {
    const go = vi.spyOn(navigation, "go").mockImplementation(() => {});
    window.history.replaceState(null, "", "/welcome?sheet=signup");
    enterApp({ newUser: true });
    window.history.replaceState(null, "", "/welcome?next=%2Fg%2F7KQ2WD&sheet=signup");
    enterApp({ newUser: true });
    expect(go.mock.calls).toEqual([["/?sheet=place"], ["/g/7KQ2WD"]]);
  });

  it("never opens another website", () => {
    const go = vi.spyOn(navigation, "go").mockImplementation(() => {});
    for (const next of ["https://example.com", "//example.com", "/welcome"]) {
      window.history.replaceState(null, "", `/welcome?next=${encodeURIComponent(next)}`);
      enterApp();
    }
    expect(go.mock.calls).toEqual([["/"], ["/"], ["/"]]);
  });
});
