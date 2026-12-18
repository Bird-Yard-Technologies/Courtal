import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { tabTo } from "./keyboard";
import { expectLayoutOk } from "./layout";
import { ME, profileLoaded, setUpProfile } from "./profile-fixtures";

/*
 * The Account sheet (COURTAL-201), from Profile's settings: the email, the password and how you sign in. The
 * tests play the backend with page.route. Every password here is made up for the test.
 */

const ACCOUNT = 'dialog[data-sheet="account"]';
const EMAIL = 'dialog[data-sheet="account-email"]';
const PASSWORD = 'dialog[data-sheet="account-password"]';
const OLD = "old-made-up-password";
const NEW = "new-made-up-password";

const problem = (type: string, status: number, field?: string) => ({
  status,
  contentType: "application/problem+json",
  body: JSON.stringify({
    type: `https://courtal.app/problems/${type}`,
    title: type,
    status,
    errors: field ? [{ field, message: "x" }] : undefined,
  }),
});

type Server = {
  emails: unknown[];
  passwords: unknown[];
  /** Refuses the next change this way. */
  refuse?: ReturnType<typeof problem>;
};

async function setUp(page: Page, baseURL: string | undefined, signInMethods: string[] = ["email", "google"]) {
  const profile = await setUpProfile(page, baseURL, { me: { ...ME, signInMethods } });
  const server: Server = { emails: [], passwords: [] };
  await page.route("**/api/v1/me/email", (route) => {
    server.emails.push(route.request().postDataJSON());
    return route.fulfill(server.refuse ?? { status: 202 });
  });
  await page.route("**/api/v1/me/password", (route) => {
    const body = route.request().postDataJSON() as { currentPassword?: string };
    server.passwords.push(body);
    if (server.refuse) return route.fulfill(server.refuse);
    if (profile.me.signInMethods.includes("email") && body.currentPassword !== OLD) {
      return route.fulfill(problem("validation", 400, "currentPassword"));
    }
    profile.me = { ...profile.me, signInMethods: [...new Set([...profile.me.signInMethods, "email"])] };
    return route.fulfill({
      json: { user: profile.me, newUser: false, accessTokenExpiresAt: "2026-12-10T13:15:00Z" },
    });
  });
  await page.goto("/profile");
  await profileLoaded(page);
  return server;
}

/** Waits for a sheet's opening animation to end. */
async function settled(page: Page, selector: string) {
  await expect(page.locator(selector)).toHaveAttribute("data-state", "open");
  await page.waitForFunction(
    (s) =>
      document
        .querySelector(s)
        ?.getAnimations({ subtree: true })
        .every((animation) => animation.playState === "finished") ?? false,
    selector,
  );
}

async function openAccount(page: Page) {
  await page
    .getByRole("region", { name: "Settings" })
    .getByRole("button", { name: "Account", exact: true })
    .click();
  await settled(page, ACCOUNT);
  return page.locator(ACCOUNT);
}

const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });

test.describe("The Account sheet", () => {
  test("shows the email, the password and how you sign in", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    const s = await openAccount(page);
    await expect(page).toHaveURL(/\?sheet=account$/);
    await expect(s.getByRole("button", { name: /^Email/ })).toContainText("iarina@example.com");
    await expect(s.getByRole("button", { name: /^Password/ })).toContainText("Change password");
    await expect(s.getByRole("list", { name: "You sign in with" }).getByRole("listitem")).toHaveText([
      "Email and password",
      "Google",
    ]);
    await expectLayoutOk(page, { within: ACCOUNT });
    const results = await new AxeBuilder({ page }).include(ACCOUNT).analyze();
    expect(results.violations).toEqual([]);
  });

  test("sends a link to the new email, and keeps the old one until it is opened", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    const account = await openAccount(page);
    await account.getByRole("button", { name: /^Email/ }).click();
    await settled(page, EMAIL);
    const s = page.locator(EMAIL);
    const field = s.getByRole("textbox", { name: "New email" });
    await expect(field).toHaveAccessibleDescription(
      "We send a link to the new address. You keep iarina@example.com until you open it.",
    );
    await expectLayoutOk(page, { within: EMAIL });
    const results = await new AxeBuilder({ page }).include(EMAIL).analyze();
    expect(results.violations).toEqual([]);

    // What the website can tell by itself is not sent.
    const send = s.getByRole("button", { name: "Send the link" });
    await send.click();
    await expect(field).toHaveAccessibleDescription("Enter your email.");
    await expect(field).toBeFocused();
    await field.fill("iarina@");
    await send.click();
    await expect(field).toHaveAccessibleDescription("Enter a valid email address.");
    await field.fill("IARINA@example.com");
    await send.click();
    await expect(field).toHaveAccessibleDescription("This is already your email.");
    expect(server.emails).toEqual([]);

    server.refuse = problem("email-taken", 409);
    await field.fill("mara@example.com");
    await send.click();
    await expect(field).toHaveAccessibleDescription("This email is already used. Choose another one.");
    server.refuse = undefined;
    await field.fill("iarina.nou@example.com");
    await field.press("Enter");
    await expect(
      s.getByText(
        "Open the link we sent to iarina.nou@example.com to finish. Until then you keep iarina@example.com.",
      ),
    ).toBeVisible();
    expect(server.emails).toEqual([{ email: "mara@example.com" }, { email: "iarina.nou@example.com" }]);
    await expectLayoutOk(page, { within: EMAIL });

    await s.getByRole("button", { name: "Done" }).click();
    await expect(s).toHaveCount(0);
    await expect(account.getByRole("button", { name: /^Email/ })).toContainText("iarina@example.com");
  });

  test("changes the password with the current one", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    const account = await openAccount(page);
    await account.getByRole("button", { name: /^Password/ }).click();
    await settled(page, PASSWORD);
    const s = page.locator(PASSWORD);
    await expect(s.getByRole("heading", { name: "Change password" })).toBeVisible();
    await expectLayoutOk(page, { within: PASSWORD });
    const results = await new AxeBuilder({ page }).include(PASSWORD).analyze();
    expect(results.violations).toEqual([]);

    const current = s.getByLabel("Current password");
    const next = s.getByLabel("New password");
    const save = s.getByRole("button", { name: "Save password" });
    await next.fill("short");
    await save.click();
    await expect(current).toHaveAccessibleDescription("Enter your current password.");
    await expect(current).toBeFocused();
    await expect(next).toHaveAccessibleDescription("Use at least 10 characters.");
    expect(server.passwords).toEqual([]);

    await current.fill("not-the-password");
    await next.fill(NEW);
    await save.click();
    await expect(current).toHaveAccessibleDescription("This is not your current password.");
    await expect(page).toHaveURL(/\/profile/);

    await current.fill(OLD);
    await save.click();
    await expect(toast(page, "Password changed")).toBeVisible();
    await expect(s).toHaveCount(0);
    expect(server.passwords.at(-1)).toEqual({ currentPassword: OLD, newPassword: NEW });

    // What was typed is gone when the form opens again.
    await account.getByRole("button", { name: /^Password/ }).click();
    await expect(current).toHaveValue("");
    await expect(next).toHaveValue("");
  });

  test("works with the keyboard alone (COURTAL-105)", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    const opener = page
      .getByRole("region", { name: "Settings" })
      .getByRole("button", { name: "Account", exact: true });
    await opener.focus();
    await page.keyboard.press("Enter");
    await settled(page, ACCOUNT);
    const account = page.locator(ACCOUNT);
    const row = account.getByRole("button", { name: /^Password/ });
    await tabTo(page, row);
    await page.keyboard.press("Enter");
    await settled(page, PASSWORD);

    const s = page.locator(PASSWORD);
    await tabTo(page, s.getByLabel("Current password"));
    await page.keyboard.type(OLD);
    await tabTo(page, s.getByLabel("New password"));
    await page.keyboard.type(NEW);
    await page.keyboard.press("Enter");
    await expect(toast(page, "Password changed")).toBeVisible();
    await expect(s).toHaveCount(0);
    expect(server.passwords.at(-1)).toEqual({ currentPassword: OLD, newPassword: NEW });

    // Back on the Account sheet, at the row that opened the form; Escape closes it too.
    await expect(row).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(account).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test("sets a password for an account that only signs in with Google", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL, ["google"]);
    const account = await openAccount(page);
    await expect(account.getByRole("list").getByRole("listitem")).toHaveText(["Google"]);
    await account.getByRole("button", { name: /^Password/ }).press("Enter");
    const s = page.locator(PASSWORD);
    await expect(s.getByRole("heading", { name: "Set a password" })).toBeVisible();
    await expect(s.getByLabel("Current password")).toHaveCount(0);

    server.refuse = problem("validation", 400, "newPassword");
    await s.getByLabel("New password").fill("1234567890");
    await s.getByRole("button", { name: "Save password" }).click();
    await expect(s.getByLabel("New password")).toHaveAccessibleDescription(
      "This password is too easy to guess. Choose another one.",
    );
    server.refuse = undefined;
    await s.getByLabel("New password").fill(NEW);
    await s.getByLabel("New password").press("Enter");
    await expect(toast(page, "Password set")).toBeVisible();
    expect(server.passwords.at(-1)).toEqual({ newPassword: NEW });
    await expect(account.getByRole("list").getByRole("listitem")).toHaveText([
      "Google",
      "Email and password",
    ]);
    await expect(account.getByRole("button", { name: /^Password/ })).toContainText("Change password");
  });
});

test.describe("The Account sheet in Romanian", () => {
  test.use({ locale: "ro-RO" });

  test("fits in Romanian too", async ({ page, baseURL }) => {
    await setUpProfile(page, baseURL, { language: "ro" });
    await page.goto("/profile?sheet=account");
    await settled(page, ACCOUNT);
    await expect(page.locator(ACCOUNT).getByRole("list", { name: "Intri în cont cu" })).toContainText(
      "Email și parolă",
    );
    await expectLayoutOk(page, { within: ACCOUNT });
    await page
      .locator(ACCOUNT)
      .getByRole("button", { name: /^Parolă/ })
      .click();
    await settled(page, PASSWORD);
    await expectLayoutOk(page, { within: PASSWORD });
  });
});
