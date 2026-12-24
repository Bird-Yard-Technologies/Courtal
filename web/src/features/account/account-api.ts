"use client";

import { browserApi, csrfHeaders } from "@/lib/api/browser";
import type { ApiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { setMe } from "@/lib/me";
import { noteSession } from "@/lib/session";

type Problem = components["schemas"]["Problem"];

const namesField = (problem: unknown, field: string) =>
  !!(problem as Problem | undefined)?.errors?.some((error) => error.field === field);

/**
 * How asking for a new email went:
 * - sent: a link is on its way to the new address; the account keeps its old email until it is opened;
 * - invalid: not an address the backend takes;
 * - taken: another account uses it;
 * - too-many: too many links in a short time;
 * - failed: anything else.
 */
export type ChangeEmailResult = "sent" | "invalid" | "taken" | "too-many" | "failed";

export async function changeEmail(email: string, api: ApiClient = browserApi()): Promise<ChangeEmailResult> {
  try {
    const { response } = await api.POST("/api/v1/me/email", {
      body: { email: email.trim() },
      headers: await csrfHeaders(api),
    });
    if (response.ok) return "sent";
    if (response.status === 400) return "invalid";
    if (response.status === 409) return "taken";
    return response.status === 429 ? "too-many" : "failed";
  } catch {
    return "failed";
  }
}

/**
 * How changing the password went:
 * - done: every other device is signed out, and this one has a new session;
 * - wrong: the current password is not right;
 * - weak: the new password is too easy to guess, or too short;
 * - too-many: too many tries in a short time;
 * - failed: anything else.
 */
export type SetPasswordResult = "done" | "wrong" | "weak" | "too-many" | "failed";

/** Changes the password, or sets one for an account that only signs in with Google (`current` left out). */
export async function setPassword(
  { current, next }: { current?: string; next: string },
  api: ApiClient = browserApi(),
): Promise<SetPasswordResult> {
  try {
    const { data, error, response } = await api.PUT("/api/v1/me/password", {
      body: { currentPassword: current, newPassword: next },
      headers: await csrfHeaders(api),
    });
    if (data) {
      // The answer is a new session for this device, with the sign-in methods as they are now.
      noteSession(data.accessTokenExpiresAt, response);
      setMe(data.user);
      return "done";
    }
    if (response.status === 400) return namesField(error, "currentPassword") ? "wrong" : "weak";
    return response.status === 429 ? "too-many" : "failed";
  } catch {
    return "failed";
  }
}
