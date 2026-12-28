import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { GOOGLE_STAND_IN } from "./google";
import { expectLayoutOk } from "./layout";

/*
 * Welcome, Create account, Welcome back and the reset password page (COURTAL-54). The tests answer the
 * sign-in calls themselves, and stand in for Google's script, so no test ever contacts Google: the stand-in
 * draws a 40 px high button, as Google does, and hands over an ID token when it is tapped.
 */

const SESSION = {
  user: {
    id: "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63",
    email: "ana.pop@example.com",
    firstName: "ana.pop",
    lastName: null,
    cityId: "cluj",
    mainSport: "all",
    language: "en",
    avatarUrl: null,
    sports: [],
    signInMethods: ["email"],
    createdAt: "2026-12-11T10:00:00Z",
  },
  newUser: true,
  accessToken: null,
  accessTokenExpiresAt: "2026-12-11T10:15:00Z",
  refreshToken: null,
  refreshTokenExpiresAt: null,
};

type Answer = { status: number; body?: unknown };

const problem = (type: string, status: number, extra: object = {}): Answer => ({
  status,
  body: { type: `https://courtal.app/problems/${type}`, title: type, status, ...extra },
});

/** Answers one API path, and returns the bodies it was sent. */
async function answer(page: Page, path: string, ...answers: Answer[]) {
  const bodies: Array<Record<string, unknown>> = [];
  await page.route(`**/api/v1/${path}`, async (route: Route) => {
    const next = answers[Math.min(bodies.length, answers.length - 1)];
    bodies.push((route.request().postDataJSON() ?? {}) as Record<string, unknown>);
    await route.fulfill({
      status: next.status,
      contentType: next.status < 300 ? "application/json" : "application/problem+json",
      body: next.body === undefined ? "" : JSON.stringify(next.body),
    });
  });
  return bodies;
}

const sheet = (page: Page, name: "signup" | "signin") => page.locator(`dialog[data-sheet="${name}"]`);

async function openSheet(page: Page, name: "signup" | "signin", button: string) {
  await page.goto("/welcome");
  await page.getByRole("button", { name: button, exact: true }).click();
  await expect(sheet(page, name)).toHaveAttribute("data-state", "open");
  await expect(page).toHaveURL(new RegExp(`\\?sheet=${name}$`));
  // Let the sheet finish sliding up.
  await page.waitForTimeout(500);
  return sheet(page, name);
}

const openSignUp = (page: Page) => openSheet(page, "signup", "Get started");
const openSignIn = (page: Page) => openSheet(page, "signin", "I have an account");

/** Home, and for a new account "Your place" open over it (decision D5, COURTAL-140). */
async function expectHome(page: Page, { newUser = false } = {}) {
  await expect(page).toHaveURL(newUser ? "/?sheet=place" : "/");
  await expect(page.getByRole("heading", { level: 1, name: "Find your game." })).toBeAttached();
  if (newUser) await expect(page.getByRole("dialog", { name: "Your place" })).toBeVisible();
}

test.describe("Welcome and sign-in", () => {
  let googleScripts: string[];

  test.beforeEach(async ({ page }) => {
    googleScripts = [];
    await page.route("https://accounts.google.com/**", async (route) => {
      googleScripts.push(route.request().url());
      await route.fulfill({ status: 200, contentType: "text/javascript", body: GOOGLE_STAND_IN });
    });
  });

  test("Welcome shows the city, the wordmark and the two buttons", async ({ page }) => {
    await page.goto("/welcome");
    await expect(page.getByText("Cluj-Napoca")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Courtal" })).toBeVisible();
    await expect(page.getByText("Find your game.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Get started" })).toBeVisible();
    await expect(page.getByRole("button", { name: "I have an account" })).toBeVisible();
    await expectLayoutOk(page);
    // Only looking at Welcome never contacts Google.
    expect(googleScripts).toEqual([]);
  });

  test("Get started opens Create account", async ({ page }) => {
    const s = await openSignUp(page);
    await expect(s.getByRole("heading", { name: "Create account" })).toBeVisible();
    await expect(s.getByRole("button", { name: /Apple/ })).toHaveCount(0);
    await expect(s.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    await expect(s.getByRole("textbox", { name: "Email" })).toBeVisible();
    await expect(s.getByRole("textbox", { name: "Password" })).toBeVisible();
    await expect(s.getByRole("button", { name: "Continue", exact: true })).toBeVisible();
    await expect(s.getByRole("button", { name: "Forgot password?" })).toHaveCount(0);
    expect(googleScripts).toEqual(["https://accounts.google.com/gsi/client?hl=en"]);

    await expectLayoutOk(page, { within: "dialog[open]" });
    const results = await new AxeBuilder({ page }).include('dialog[data-sheet="signup"]').analyze();
    expect(results.violations).toEqual([]);
  });

  test("Google's button is no taller than Continue and no wider than the sheet", async ({ page }) => {
    const s = await openSignUp(page);
    const google = (await s.getByRole("button", { name: "Continue with Google" }).boundingBox())!;
    const submit = (await s.getByRole("button", { name: "Continue", exact: true }).boundingBox())!;
    const card = (await s.locator("form").boundingBox())!;
    expect(google.height).toBeGreaterThanOrEqual(44);
    expect(google.height).toBeLessThanOrEqual(submit.height + 1);
    expect(google.x).toBeGreaterThanOrEqual(card.x - 1);
    expect(google.x + google.width).toBeLessThanOrEqual(card.x + card.width + 1);
  });

  test("a new person signs up with email and lands on Home", async ({ page }) => {
    const sent = await answer(page, "auth/sign-up", { status: 201, body: SESSION });
    const s = await openSignUp(page);
    // A last name typed with it is not shown to other players (COURTAL-400).
    await s.getByRole("textbox", { name: "First name" }).fill("Ana Pop");
    await expect(s.getByText("Other players only see “Ana”.")).toBeVisible();
    await s.getByRole("textbox", { name: "First name" }).fill("Ana");
    await expect(s.getByText("Other players only see")).toHaveCount(0);
    await s.getByRole("textbox", { name: "Email" }).fill("ana.pop@example.com");
    await s.getByRole("textbox", { name: "Password" }).fill("correct-horse-battery");
    await s.getByRole("button", { name: "Continue", exact: true }).click();
    await expectHome(page, { newUser: true });
    expect(sent).toEqual([
      { firstName: "Ana", email: "ana.pop@example.com", password: "correct-horse-battery", language: "en" },
    ]);
  });

  test("sign-up errors show next to the field", async ({ page }) => {
    const sent = await answer(
      page,
      "auth/sign-up",
      problem("email-taken", 409),
      problem("validation", 400, {
        errors: [{ field: "password", message: "This password is too easy to guess. Choose another one." }],
      }),
    );
    const s = await openSignUp(page);
    const email = s.getByRole("textbox", { name: "Email" });
    const password = s.getByRole("textbox", { name: "Password" });
    const submit = s.getByRole("button", { name: "Continue", exact: true });

    // Nothing typed: each field says what it needs, and nothing is sent.
    await submit.click();
    await expect(email).toHaveAccessibleDescription("Enter your email.");
    await expect(password).toHaveAccessibleDescription("Use at least 10 characters.");
    const firstName = s.getByRole("textbox", { name: "First name" });
    await expect(firstName).toHaveAccessibleDescription("Enter your first name.");
    await expect(firstName).toBeFocused();
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await expectLayoutOk(page, { within: "dialog[open]" });

    await firstName.fill("Ana");
    await email.fill("ana.pop");
    await password.fill("too-short");
    await submit.click();
    await expect(email).toHaveAccessibleDescription("Enter a valid email address.");
    await expect(password).toHaveAccessibleDescription("Use at least 10 characters.");
    expect(sent).toEqual([]);

    // The backend knows the email.
    await email.fill("ana.pop@example.com");
    await password.fill("correct-horse-battery");
    await submit.click();
    await expect(email).toHaveAccessibleDescription("An account with this email already exists.");
    await expect(s.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
    await expectLayoutOk(page, { within: "dialog[open]" });
    await expect(email).toBeFocused();
    await expect(password).not.toHaveAttribute("aria-invalid", "true");

    // The backend refuses a password that is easy to guess. Typing clears the line of the field typed in.
    await email.fill("ana@example.com");
    await expect(email).not.toHaveAttribute("aria-invalid", "true");
    await password.fill("1234567890");
    await submit.click();
    await expect(password).toHaveAccessibleDescription(
      "This password is too easy to guess. Choose another one.",
    );
    await expect(password).toBeFocused();
    await expect(page).toHaveURL(/\?sheet=signup$/);
    expect(sent).toHaveLength(2);
  });

  test("an email with an account goes on to signing in, for the page they came for (COURTAL-384)", async ({
    page,
  }) => {
    await answer(page, "auth/sign-up", problem("email-taken", 409));
    const sent = await answer(page, "auth/sign-in", { status: 200, body: { ...SESSION, newUser: false } });
    await page.goto("/welcome?next=%2Fgames&sheet=signup");
    const up = page.locator('dialog[data-sheet="signup"]');
    await up.getByRole("textbox", { name: "First name" }).fill("Ana");
    await up.getByRole("textbox", { name: "Email" }).fill("ana.pop@example.com");
    await up.getByRole("textbox", { name: "Password" }).fill("correct-horse-battery");
    await up.getByRole("button", { name: "Continue", exact: true }).click();
    await up.getByRole("button", { name: "Sign in", exact: true }).click();

    const into = page.locator('dialog[data-sheet="signin"]');
    await expect(into.getByRole("textbox", { name: "Email" })).toHaveValue("ana.pop@example.com");
    expect(page.url()).not.toContain("ana.pop");
    await into.getByRole("textbox", { name: "Password" }).fill("correct-horse-battery");
    await into.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/games$/);
    expect(sent).toHaveLength(1);
  });

  test("I have an account opens Welcome back, and signing in lands on Home", async ({ page }) => {
    const sent = await answer(page, "auth/sign-in", { status: 200, body: { ...SESSION, newUser: false } });
    const s = await openSignIn(page);
    await expect(s.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    await expect(s.getByRole("button", { name: /Apple/ })).toHaveCount(0);
    await expect(s.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
    await expect(s.getByRole("button", { name: "Forgot password?" })).toBeVisible();
    await expectLayoutOk(page, { within: "dialog[open]" });
    const results = await new AxeBuilder({ page }).include('dialog[data-sheet="signin"]').analyze();
    expect(results.violations).toEqual([]);

    await s.getByRole("textbox", { name: "Email" }).fill("ana.pop@example.com");
    await s.getByRole("textbox", { name: "Password" }).fill("correct-horse-battery");
    await s.getByRole("button", { name: "Sign in", exact: true }).click();
    await expectHome(page);
    expect(sent).toEqual([{ email: "ana.pop@example.com", password: "correct-horse-battery" }]);
  });

  test("a wrong password and too many attempts say so", async ({ page }) => {
    await answer(
      page,
      "auth/sign-in",
      problem("invalid-credentials", 401),
      problem("too-many-requests", 429),
    );
    const s = await openSignIn(page);
    const password = s.getByRole("textbox", { name: "Password" });
    await s.getByRole("textbox", { name: "Email" }).fill("ana.pop@example.com");
    // Signing in has no minimum length: an old, short password must still reach the backend.
    await password.fill("short");
    await s.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(password).toHaveAccessibleDescription("Wrong email or password.");
    await expect(password).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(s.getByRole("alert")).toHaveText("Too many attempts. Wait a minute and try again.");
    await expect(password).not.toHaveAttribute("aria-invalid", "true");
    await expectLayoutOk(page, { within: "dialog[open]" });
    await expect(page).toHaveURL(/\?sheet=signin$/);
  });

  test("Forgot password sends the link to the email in the field", async ({ page }) => {
    const sent = await answer(page, "auth/password-reset", { status: 202 });
    const s = await openSignIn(page);
    const email = s.getByRole("textbox", { name: "Email" });
    await s.getByRole("button", { name: "Forgot password?" }).click();
    await expect(email).toHaveAccessibleDescription("Enter your email to get a reset link.");
    await expect(email).toBeFocused();
    expect(sent).toEqual([]);

    await email.fill("ana.pop@example.com");
    await s.getByRole("button", { name: "Forgot password?" }).click();
    await expect(page.getByRole("status")).toHaveText("Reset link sent");
    expect(sent).toEqual([{ email: "ana.pop@example.com" }]);
    await expect(email).not.toHaveAttribute("aria-invalid", "true");
  });

  test("a new person signs up with Google and lands on Home", async ({ page }) => {
    const sent = await answer(page, "auth/google", { status: 200, body: SESSION });
    const s = await openSignUp(page);
    await s.getByRole("button", { name: "Continue with Google" }).click();
    await expectHome(page, { newUser: true });
    expect(sent).toEqual([{ idToken: "e2e-google-id-token" }]);
  });

  test("signing in with Google says so when it does not work", async ({ page }) => {
    await answer(page, "auth/google", problem("not-implemented", 501), problem("invalid-token", 401));
    const s = await openSignIn(page);
    const google = s.getByRole("button", { name: "Sign in with Google" });
    await google.click();
    await expect(page.getByRole("status")).toHaveText("Sign in with Google is not available right now.");
    await google.click();
    await expect(page.getByRole("status")).toHaveText("Signing in with Google did not work. Try again.");
    await expect(page).toHaveURL(/\?sheet=signin$/);
  });

  test("Google sign-in to an account whose email is not confirmed asks to confirm it first (D29, Q1)", async ({
    page,
  }) => {
    await answer(page, "auth/google", problem("email-not-confirmed", 409));
    const s = await openSignIn(page);
    await s.getByRole("button", { name: "Sign in with Google" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "Confirm your email first: open the link we sent you, or reset your password. Then sign in with Google again.",
    );
    await expect(page).toHaveURL(/\?sheet=signin$/);
  });

  test("without Google's script, the button says Google sign-in is not available", async ({ page }) => {
    await page.unroute("https://accounts.google.com/**");
    await page.route("https://accounts.google.com/**", (route) => route.abort());
    const s = await openSignUp(page);
    const google = s.getByRole("button", { name: "Continue with Google" });
    await google.click();
    await expect(page.getByRole("status")).toHaveText("Sign in with Google is not available right now.");
    await expectLayoutOk(page, { within: "dialog[open]" });
  });

  test("works with the keyboard alone", async ({ page }) => {
    const sent = await answer(page, "auth/sign-in", { status: 200, body: SESSION });
    await page.goto("/welcome");
    await page.getByRole("button", { name: "I have an account" }).focus();
    await page.keyboard.press("Enter");
    const s = sheet(page, "signin");
    await expect(s).toHaveAttribute("data-state", "open");
    await page.waitForTimeout(500);

    // Escape closes the sheet and gives the focus back.
    await page.keyboard.press("Escape");
    await expect(s).toHaveCount(0);
    await expect(page.getByRole("button", { name: "I have an account" })).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(s).toHaveAttribute("data-state", "open");
    await s.getByRole("textbox", { name: "Email" }).focus();
    await page.keyboard.type("ana.pop@example.com");
    await page.keyboard.press("Tab");
    await expect(s.getByRole("textbox", { name: "Password" })).toBeFocused();
    await page.keyboard.type("correct-horse-battery");
    await page.keyboard.press("Enter");
    await expectHome(page, { newUser: true });
    expect(sent).toHaveLength(1);
  });

  test("with less room, as when the keyboard is open, each field and the button can still be reached", async ({
    page,
  }) => {
    const s = await openSignUp(page);
    // A phone's keyboard takes about 300 px from the bottom of the screen. Playwright has no keyboard, so
    // the test makes the screen that much shorter; real keyboards are checked on real phones (E11-S7).
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: size.width, height: Math.max(260, size.height - 300) });
    for (const name of ["First name", "Email", "Password"]) {
      const field = s.getByRole("textbox", { name });
      await field.focus();
      // What a browser does for the field being typed in.
      await field.scrollIntoViewIfNeeded();
      await expect(field).toBeInViewport({ ratio: 0.95 });
    }
    await expect(s.getByRole("button", { name: "Continue", exact: true })).toBeInViewport({ ratio: 0.95 });
    await expectLayoutOk(page, { within: "dialog[open]" });
  });

  test.describe("in Romanian", () => {
    test.use({ locale: "ro-RO" });

    test("the screens and Google's button follow the browser's language", async ({ page }) => {
      const sent = await answer(page, "auth/sign-up", { status: 201, body: SESSION });
      const s = await openSheet(page, "signup", "Începe");
      await expect(page.getByRole("button", { name: "Am deja cont" })).toBeAttached();
      await expect(s.getByRole("heading", { name: "Creează cont" })).toBeVisible();
      await expect(s.getByRole("button", { name: /Apple/ })).toHaveCount(0);
      expect(googleScripts).toEqual(["https://accounts.google.com/gsi/client?hl=ro"]);
      await expect(s.locator('[data-locale="ro"]')).toBeVisible();

      const submit = s.getByRole("button", { name: "Continuă", exact: true });
      await submit.click();
      await expect(s.getByRole("textbox", { name: "Email" })).toHaveAccessibleDescription(
        "Scrie adresa ta de email.",
      );
      await expectLayoutOk(page, { within: "dialog[open]" });

      await s.getByRole("textbox", { name: "Prenume" }).fill("Ana");
      await s.getByRole("textbox", { name: "Email" }).fill("ana.pop@example.com");
      await s.getByRole("textbox", { name: "Parolă" }).fill("correct-horse-battery");
      await submit.click();
      // A new account: "Locul tău" opens over Home (COURTAL-140).
      await expect(page).toHaveURL("/?sheet=place");
      await expect(page.getByRole("dialog", { name: "Locul tău" })).toBeVisible();
      expect(sent[0].language).toBe("ro");
    });
  });
});

test.describe("Reset password", () => {
  test("sets the new password with the link's token, then leads to Sign in", async ({ page }) => {
    const sent = await answer(page, "auth/password-reset/confirm", { status: 204 });
    await page.goto("/reset-password?token=pr_e2e");
    await expect(page.getByRole("heading", { level: 1, name: "Set a new password" })).toBeVisible();
    const field = page.getByRole("textbox", { name: "New password" });
    await expect(field).toHaveAccessibleDescription("At least 10 characters.");
    await expectLayoutOk(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await field.fill("too-short");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(field).toHaveAccessibleDescription("Use at least 10 characters.");
    await expect(field).toBeFocused();
    expect(sent).toEqual([]);

    await field.fill("a-new-long-password");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toHaveText("Your password is changed.");
    expect(sent).toEqual([{ token: "pr_e2e", newPassword: "a-new-long-password" }]);
    await expectLayoutOk(page);

    await page.getByRole("link", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/welcome?sheet=signin");
    await expect(sheet(page, "signin")).toHaveAttribute("data-state", "open");
  });

  test("a used or expired link says so", async ({ page }) => {
    await answer(page, "auth/password-reset/confirm", problem("invalid-token", 401));
    await page.goto("/reset-password?token=pr_old");
    await page.getByRole("textbox", { name: "New password" }).fill("a-new-long-password");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "This link has expired or was already used. Ask for a new one with Forgot password.",
    );
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
    await expect(page.getByRole("textbox")).toHaveCount(0);
  });

  test("a link without a token says the same, and a refused password says why", async ({ page }) => {
    await page.goto("/reset-password");
    await expect(page.getByRole("status")).toContainText("This link has expired or was already used.");

    await answer(
      page,
      "auth/password-reset/confirm",
      problem("validation", 400, { errors: [{ field: "newPassword", message: "Too easy to guess." }] }),
    );
    await page.goto("/reset-password?token=pr_e2e");
    const field = page.getByRole("textbox", { name: "New password" });
    await field.fill("1234567890");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(field).toHaveAccessibleDescription(
      "This password is too easy to guess. Choose another one.",
    );
    await expectLayoutOk(page);
  });
});
