import type { Page } from "@playwright/test";

import { ME } from "./profile-fixtures";

/*
 * Stands in for the backend's session in the tests that sign in, sign up or let a session run out
 * (session.spec.ts, invite.spec.ts). It sets and clears the backend's session cookie as the backend does.
 */

const session = (accessTokenExpiresAt: string) => ({
  user: ME,
  newUser: false,
  accessToken: null,
  accessTokenExpiresAt,
  refreshToken: null,
  refreshTokenExpiresAt: null,
});

const unauthorized = (type: string) => ({
  status: 401,
  contentType: "application/problem+json",
  body: JSON.stringify({ type: `https://courtal.app/problems/${type}`, title: type, status: 401 }),
});

export type Backend = {
  /** While true, the access token has run out: the user answers 401. */
  expired: boolean;
  /** Whether the refresh token still works. */
  refreshable: boolean;
  refreshes: number;
  signIns: number;
  /** Until when the access token of the next session works. */
  expiresAt: string;
};

/** Stands in for the backend's session: sign-in, sign-up, refresh, sign-out and the signed-in user. */
export async function setUp(page: Page, baseURL: string | undefined): Promise<Backend> {
  const backend: Backend = {
    expired: false,
    refreshable: true,
    refreshes: 0,
    signIns: 0,
    expiresAt: "2099-01-01T00:00:00Z",
  };
  const setCookie = () =>
    page.context().addCookies([{ name: "courtal_session", value: "e2e", url: baseURL!, httpOnly: true }]);

  await page.route("**/api/v1/auth/csrf", (route) => route.fulfill({ status: 204 }));
  for (const path of ["sign-in", "sign-up"]) {
    await page.route(`**/api/v1/auth/${path}`, async (route) => {
      backend.signIns += 1;
      backend.expired = false;
      backend.refreshable = true;
      await setCookie();
      await route.fulfill({ status: path === "sign-up" ? 201 : 200, json: session(backend.expiresAt) });
    });
  }
  await page.route("**/api/v1/auth/refresh", async (route) => {
    backend.refreshes += 1;
    if (!backend.refreshable) return route.fulfill(unauthorized("invalid-token"));
    backend.expired = false;
    await setCookie();
    return route.fulfill({ json: session("2099-01-01T00:00:00Z") });
  });
  await page.route("**/api/v1/auth/sign-out", async (route) => {
    await page.context().clearCookies({ name: "courtal_session" });
    await route.fulfill({ status: 204 });
  });
  await page.route(/\/api\/v1\/me$/, (route) =>
    backend.expired ? route.fulfill(unauthorized("unauthorized")) : route.fulfill({ json: ME }),
  );
  return backend;
}
