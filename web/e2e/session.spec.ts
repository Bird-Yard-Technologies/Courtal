import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { standInForGoogle } from "./google";
import { expectLayoutOk } from "./layout";
import { ME, setUpProfile } from "./profile-fixtures";

/*
 * The signed-in session (COURTAL-55): pages that need an account send signed-out visitors to Welcome and
 * take them back after signing in, a session that ran out is refreshed without the person noticing, one
 * that cannot be refreshed shows Welcome back with a short message, and signing out clears everything.
 *
 * The tests answer the sign-in calls themselves, and set and clear the backend's session cookie as the
 * backend does. Everything else is answered by the mock server.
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

type Backend = {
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
async function setUp(page: Page, baseURL: string | undefined): Promise<Backend> {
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

const sheet = (page: Page) => page.locator('dialog[data-sheet="signin"]');

/** Waits for the open sheet's animation to end, as the centred dialog on desktop grows from 96%. */
async function settled(page: Page) {
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
  await page.waitForFunction(
    () =>
      document
        .querySelector('dialog[data-sheet="signin"]')
        ?.getAnimations({ subtree: true })
        .every((animation) => animation.playState === "finished") ?? false,
  );
}

/** Fills in Welcome back, which must be open, and signs in. */
async function signIn(page: Page) {
  const s = sheet(page);
  await expect(s).toHaveAttribute("data-state", "open");
  await s.getByRole("textbox", { name: "Email" }).fill("ana.pop@example.com");
  await s.getByRole("textbox", { name: "Password" }).fill("correct-horse-battery");
  await s.getByRole("button", { name: "Sign in", exact: true }).click();
}

/**
 * Signs out from the Profile tab. It waits until the whole page has arrived first: the sections above
 * Settings push it down as they load, and a tap made meanwhile lands beside the button.
 */
async function signOut(page: Page) {
  await expect(page.getByRole("region", { name: "History" }).getByRole("listitem").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Your games" }).getByRole("listitem").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Badges" }).getByRole("listitem")).toHaveCount(6);
  await expect(page.locator("main ul").first()).not.toHaveAttribute("aria-busy");
  await page.getByRole("region", { name: "Settings" }).getByRole("button", { name: "Sign out" }).click();
}

const cookieNames = async (page: Page) => (await page.context().cookies()).map((cookie) => cookie.name);
const stamp = (page: Page) => page.evaluate(() => window.localStorage.getItem("courtal.session"));

test.describe("A signed-out visitor", () => {
  test.use({ signedIn: false });

  test("is sent to Welcome from every page that needs an account", async ({ page }) => {
    for (const [path, welcome] of [
      ["/", "/welcome"],
      ["/games", "/welcome?next=%2Fgames"],
      ["/courts", "/welcome?next=%2Fcourts"],
      ["/profile?sheet=profile-name", "/welcome?next=%2Fprofile%3Fsheet%3Dprofile-name"],
      ["/ro/games", "/ro/welcome?next=%2Fro%2Fgames"],
    ]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(welcome);
      await expect(page.getByRole("heading", { level: 1, name: "Courtal" })).toBeVisible();
    }
    await expectLayoutOk(page);
  });

  test("opens the pages that need no account", async ({ page }) => {
    for (const path of ["/welcome", "/reset-password?token=abc"]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(path);
    }
  });

  test("signs in and lands on the page they came for", async ({ page, baseURL }) => {
    const backend = await setUp(page, baseURL);
    await page.goto("/games?view=list");
    await expect(page).toHaveURL("/welcome?next=%2Fgames%3Fview%3Dlist");

    await page.getByRole("button", { name: "I have an account", exact: true }).click();
    await signIn(page);
    await expect(page).toHaveURL("/games?view=list");
    await expect(page.getByRole("heading", { level: 1, name: "Open games" })).toBeVisible();
    expect(backend.signIns).toBe(1);

    // Still signed in after a reload, and Back does not reopen the sign-in sheet.
    await page.reload();
    await expect(page).toHaveURL("/games?view=list");
    await page.goBack();
    await expect(sheet(page)).toHaveCount(0);
  });

  test("creates an account and lands on the page they came for", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await page.goto("/profile");
    await page.getByRole("button", { name: "Get started", exact: true }).click();
    const s = page.locator('dialog[data-sheet="signup"]');
    await s.getByRole("textbox", { name: "Email" }).fill("ana.pop@example.com");
    await s.getByRole("textbox", { name: "Password" }).fill("correct-horse-battery");
    await s.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page).toHaveURL("/profile");
    await expect(page.getByRole("region", { name: "Settings" })).toBeVisible();
  });

  test("lands on Home when the address names another website", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await page.goto("/welcome?next=https%3A%2F%2Fexample.com%2Fgames");
    await page.getByRole("button", { name: "I have an account", exact: true }).click();
    await signIn(page);
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { level: 1, name: "Find your game." })).toBeVisible();
  });
});

test.describe("A session that ran out", () => {
  test("is refreshed without the person noticing", async ({ page, baseURL }) => {
    const backend = await setUp(page, baseURL);
    backend.expired = true;
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Profile", exact: true })).toHaveText(ME.firstName[0]);
    await expect(page).toHaveURL("/");
    expect(backend.refreshes).toBe(1);
  });

  test("opens the page long after the access token ran out", async ({ page, baseURL }) => {
    // The next day: the backend's session cookie is gone, the website's own cookie is not.
    const backend = await setUp(page, baseURL);
    backend.expired = true;
    await page.context().clearCookies({ name: "courtal_session" });
    await page.context().addCookies([{ name: "courtal_signed_in", value: "1", url: baseURL! }]);
    await page.goto("/games");
    await expect(page).toHaveURL("/games");
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Profile", exact: true })).toHaveText(ME.firstName[0]);
    expect(backend.refreshes).toBe(1);
  });

  test("shows Welcome back with a short message when it cannot be refreshed, and returns to the page", async ({
    page,
    baseURL,
  }) => {
    // Weeks later: the access token's cookie is long gone, and the refresh token no longer works.
    const backend = await setUp(page, baseURL);
    backend.expired = true;
    backend.refreshable = false;
    await page.context().clearCookies({ name: "courtal_session" });
    await page.context().addCookies([{ name: "courtal_signed_in", value: "1", url: baseURL! }]);
    await page.goto("/profile");
    await expect(page).toHaveURL("/welcome?session=expired&next=%2Fprofile&sheet=signin");
    const s = sheet(page);
    await expect(s.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    await expect(s.getByText("Your session ended. Sign in again.")).toBeVisible();
    await settled(page);
    await expectLayoutOk(page, { within: "dialog[open]" });
    const results = await new AxeBuilder({ page }).include('dialog[data-sheet="signin"]').analyze();
    expect(results.violations).toEqual([]);
    expect(await cookieNames(page)).not.toContain("courtal_signed_in");

    await signIn(page);
    await expect(page).toHaveURL("/profile");
    await expect(page.getByRole("region", { name: "Settings" })).toBeVisible();
    expect(backend.signIns).toBe(1);
  });

  test("says so in Romanian", async ({ browser, baseURL, textZoom }) => {
    test.skip(textZoom !== 1, "The wording does not change with the text size.");
    const context = await browser.newContext({ locale: "ro-RO", baseURL });
    await context.addCookies([{ name: "courtal_session", value: "e2e", url: baseURL! }]);
    const page = await context.newPage();
    await standInForGoogle(page);
    const backend = await setUp(page, baseURL);
    backend.expired = true;
    backend.refreshable = false;
    await page.goto("/games");
    await expect(page).toHaveURL("/welcome?session=expired&next=%2Fgames&sheet=signin");
    await expect(sheet(page).getByText("Sesiunea ta s-a încheiat. Intră din nou în cont.")).toBeVisible();
    await context.close();
  });

  test("is refreshed before the access token runs out, while a page is open", async ({ page, baseURL }) => {
    const backend = await setUp(page, baseURL);
    await page.clock.install({ time: new Date("2026-12-11T10:00:00Z") });
    // Signing in gives a session whose access token works for 15 minutes.
    backend.expiresAt = "2026-12-11T10:15:00Z";
    await page.goto("/welcome?sheet=signin");
    await signIn(page);
    await expect(page.getByRole("heading", { level: 1, name: "Find your game." })).toBeVisible();

    await page.clock.fastForward("12:00");
    expect(backend.refreshes).toBe(0);
    await page.clock.fastForward("02:30");
    await expect.poll(() => backend.refreshes).toBe(1);
    await expect(page).toHaveURL("/");
  });
});

test.describe("Signing out", () => {
  test("clears the session, and the pages need an account again", async ({ page, baseURL }) => {
    await setUpProfile(page, baseURL);
    await setUp(page, baseURL);
    await page.goto("/profile");
    await expect(page.getByRole("region", { name: "Settings" })).toBeVisible();
    // The server marked this browser as signed in when it served the page.
    expect(await cookieNames(page)).toEqual(expect.arrayContaining(["courtal_session", "courtal_signed_in"]));

    await signOut(page);
    await expect(page).toHaveURL("/welcome");
    await expect(page.getByRole("button", { name: "Get started", exact: true })).toBeVisible();
    const left = await cookieNames(page);
    expect(left).not.toContain("courtal_session");
    expect(left).not.toContain("courtal_signed_in");
    expect(await stamp(page)).toBeNull();

    await page.goto("/profile");
    await expect(page).toHaveURL("/welcome?next=%2Fprofile");
    await page.goBack();
    await expect(page).toHaveURL(/\/welcome/);
  });

  test("in one tab sends the other tabs to Welcome", async ({ page, baseURL }) => {
    await setUpProfile(page, baseURL);
    await setUp(page, baseURL);
    // Signing in here records the session for every tab.
    await page.goto("/welcome?next=%2Fprofile&sheet=signin");
    await signIn(page);
    await expect(page).toHaveURL("/profile");
    expect(await stamp(page)).not.toBeNull();

    const other = await page.context().newPage();
    await other.goto("/games");
    await expect(other.getByRole("heading", { level: 1 })).toBeVisible();
    await other.locator("html[data-hydrated]").waitFor({ state: "attached" });

    await signOut(page);
    await expect(page).toHaveURL("/welcome");
    await expect(other).toHaveURL("/welcome");
    await other.close();
  });
});
