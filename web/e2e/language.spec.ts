import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { tabTo } from "./keyboard";
import { expectLayoutOk } from "./layout";
import { ME, setUpProfile } from "./profile-fixtures";

/*
 * The language picked by hand (COURTAL-196), on the Account sheet. The browser here is in English. The tests
 * play the backend: the profile fixture keeps what PATCH /me saves.
 */

const ACCOUNT = 'dialog[data-sheet="account"]';
const languages = (page: Page) =>
  page.locator(ACCOUNT).getByRole("radiogroup", { name: /^(Language|Limba)$/ });
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });

const withChoice = { ...ME, language: "en", languageSetByHand: false };

async function setUp(page: Page, baseURL: string | undefined, me: typeof withChoice = withChoice) {
  const server = await setUpProfile(page, baseURL, { me });
  await page.route("**/api/v1/auth/sign-in", (route) =>
    route.fulfill({
      json: { user: server.me, newUser: false, accessTokenExpiresAt: "2026-12-10T13:15:00Z" },
    }),
  );
  return server;
}

async function openAccount(page: Page) {
  await page.goto("/profile?sheet=account");
  await expect(page.locator(ACCOUNT)).toHaveAttribute("data-state", "open");
}

test("switches the language at once, and it survives a reload and a new sign-in", async ({
  page,
  context,
  baseURL,
}) => {
  const server = await setUp(page, baseURL);
  await openAccount(page);
  await expect(languages(page).getByRole("radio")).toHaveText(["Română", "English"]);
  await expect(languages(page).getByRole("radio", { name: "English" })).toBeChecked();
  await languages(page).scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await expectLayoutOk(page, { within: ACCOUNT });

  await languages(page).getByRole("radio", { name: "Română" }).click();
  // The same sheet, in Romanian.
  await expect(page.locator(ACCOUNT).getByRole("heading", { name: "Cont", exact: true })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "ro");
  await expect(languages(page).getByRole("radio", { name: "Română" })).toBeChecked();
  expect(server.writes.map((write) => write.body)).toEqual([{ language: "ro", languageSetByHand: true }]);

  await page.goto("/courts");
  await expect(page.locator("html")).toHaveAttribute("lang", "ro");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "ro");

  // Signed out, the browser's language is back.
  await page.goto("/profile");
  // Everything above Sign out is there first, so it does not move under the click.
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Ieși din cont" }).click();
  await expect(page).toHaveURL(/\/welcome/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await context.clearCookies();

  await page.goto("/welcome?sheet=signin&next=%2Fprofile");
  const signIn = page.locator('dialog[data-sheet="signin"]');
  await signIn.getByLabel("Email").fill("iarina@example.com");
  await signIn.getByLabel("Password", { exact: true }).fill("made-up-password");
  await signIn.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(heading(page, "Profil")).toBeAttached();
  await expect(page.locator("html")).toHaveAttribute("lang", "ro");
  // The choice was never overwritten from the English browser.
  expect(server.me).toMatchObject({ language: "ro", languageSetByHand: true });
});

test("a choice made on another device shows here, and the browser does not change it", async ({
  page,
  baseURL,
}) => {
  const server = await setUp(page, baseURL, { ...withChoice, language: "ro", languageSetByHand: true });
  await page.goto("/profile");
  await expect(heading(page, "Profil")).toBeAttached();
  await expect(page.locator("html")).toHaveAttribute("lang", "ro");
  expect(server.writes).toEqual([]);
});

test("without a choice, the account follows the browser", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL, { ...withChoice, language: "ro" });
  await page.goto("/profile");
  await expect.poll(() => server.writes.map((write) => write.body)).toEqual([{ language: "en" }]);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("says when the language could not be saved, and stays in the one it was", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL);
  await openAccount(page);
  server.failWrites = true;
  await languages(page).getByRole("radio", { name: "Română" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Your language could not be saved. Try again." }),
  ).toBeVisible();
  await expect(languages(page).getByRole("radio", { name: "English" })).toBeChecked();
});

test("is chosen with the keyboard alone (COURTAL-105)", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL);
  await openAccount(page);
  // Once the sheet has slid in: it moves focus inside itself when it is open.
  await page.waitForFunction(
    (s) =>
      document
        .querySelector(s)
        ?.getAnimations({ subtree: true })
        .every((animation) => animation.playState === "finished") ?? false,
    ACCOUNT,
  );
  const english = languages(page).getByRole("radio", { name: "English" });
  await expect(english).toBeChecked();
  await tabTo(page, english);
  await expect(english).toBeFocused();
  // The arrow keys move between the two, as in any group of radio buttons.
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("html")).toHaveAttribute("lang", "ro");
  await expect(languages(page).getByRole("radio", { name: "Română" })).toBeChecked();
  expect(server.writes.map((write) => write.body)).toEqual([{ language: "ro", languageSetByHand: true }]);
});
