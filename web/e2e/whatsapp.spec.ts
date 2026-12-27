import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import { setUpProfile } from "./profile-fixtures";

/*
 * WhatsApp in Profile (COURTAL-278): opening the bot's chat with a one-time code, a code that ran out, and removing
 * the link. The bot's side is made up here: `server.linkedAt` is what it does once the message was sent.
 */

type Server = {
  linkedAt: string | null;
  available: boolean;
  reminders: boolean;
  codes: number;
  removed: number;
  refuse: boolean;
};

/** `seconds`: how long each code lasts. The sheet replaces one 30 seconds before its end. */
async function setUp(page: Page, baseURL: string | undefined, changes: Partial<Server> = {}, seconds = 900) {
  const server: Server = {
    linkedAt: null,
    available: true,
    reminders: true,
    codes: 0,
    removed: 0,
    refuse: false,
    ...changes,
  };
  await setUpProfile(page, baseURL);
  await page.route(
    (url) => url.pathname === "/api/v1/me/whatsapp",
    (route) => {
      if (route.request().method() === "DELETE") {
        server.removed += 1;
        server.linkedAt = null;
        return route.fulfill({ status: 204 });
      }
      const { linkedAt, available, reminders } = server;
      return route.fulfill({ json: { linkedAt, available, reminders } });
    },
  );
  await page.route("**/api/v1/me/whatsapp/reminders", (route) => {
    if (server.refuse) return route.fulfill({ status: 500, json: { status: 500 } });
    server.reminders = route.request().postDataJSON().enabled;
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/v1/me/whatsapp/link", (route) => {
    if (server.refuse) return route.fulfill({ status: 500, json: { status: 500 } });
    server.codes += 1;
    // Only the first code is short, so the second stays while the test looks at it.
    const lasts = server.codes === 1 ? seconds : 900;
    return route.fulfill({
      json: {
        url: `https://wa.me/40700000000?text=Connect%20CODE${server.codes}`,
        expiresAt: new Date(Date.parse("2026-12-10T13:00:00Z") + lasts * 1000).toISOString(),
      },
    });
  });
  // WhatsApp itself opens in another tab, and never for real.
  await page.context().route("https://wa.me/**", (route) => route.fulfill({ body: "WhatsApp" }));
  return server;
}

const sheet = (page: Page) => page.locator('dialog[data-sheet="whatsapp"]');
const row = (page: Page) =>
  page.getByRole("region", { name: "Settings" }).getByRole("button", { name: /^WhatsApp/ });

async function open(page: Page) {
  await page.goto("/profile");
  await row(page).click();
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
  await page.waitForTimeout(500);
}

async function expectAccessible(page: Page) {
  await expectLayoutOk(page, { within: 'dialog[data-sheet="whatsapp"]' });
  const { violations } = await new AxeBuilder({ page }).include('dialog[data-sheet="whatsapp"]').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
}

test("links the number the message is sent from", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL);
  await open(page);
  await expect(row(page)).toContainText("Not linked");
  const link = sheet(page).getByRole("link", { name: "Open WhatsApp" });
  await expect(link).toHaveAttribute("href", "https://wa.me/40700000000?text=Connect%20CODE1");
  await expectAccessible(page);

  const chat = page.waitForEvent("popup");
  await link.click();
  await (await chat).close();
  await expect(sheet(page).getByText("Waiting for your message on WhatsApp.")).toBeVisible();

  server.linkedAt = "2026-12-10T13:01:00Z";
  await expect(sheet(page).getByText("Your WhatsApp is linked")).toBeVisible({ timeout: 10_000 });
  await expectAccessible(page);
  // The number is nowhere on the page.
  await expect(page.locator("body")).not.toContainText("40700000000");
  await page.keyboard.press("Escape");
  await expect(row(page)).toContainText("Linked");
});

test("gives a new code when the one that was sent ran out", async ({ page, baseURL }) => {
  // The first code is replaced after 4 seconds.
  const server = await setUp(page, baseURL, {}, 34);
  await open(page);
  const link = sheet(page).getByRole("link", { name: "Open WhatsApp" });
  const chat = page.waitForEvent("popup");
  await link.click();
  await (await chat).close();
  await expect(
    sheet(page).getByText("That code has expired. Open WhatsApp again to send a new one."),
  ).toBeVisible({ timeout: 10_000 });
  await expect(link).toHaveAttribute("href", /CODE2$/);
  expect(server.codes).toBe(2);
});

test("reminders on WhatsApp can be turned off", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL, { linkedAt: "2026-12-01T10:00:00Z" });
  await open(page);
  const reminders = sheet(page).getByRole("switch", { name: /Reminders on WhatsApp/ });
  await expect(reminders).toBeChecked();
  await reminders.click();
  await expect.poll(() => server.reminders).toBe(false);
  await expect(reminders).not.toBeChecked();

  // Not saved: it goes back and says so.
  server.refuse = true;
  await reminders.click();
  await expect(page.getByText("That was not saved. Try again.")).toBeVisible();
  await expect(reminders).not.toBeChecked();
});

test("removes the link after asking", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL, { linkedAt: "2026-12-01T10:00:00Z" });
  await open(page);
  await sheet(page).getByRole("button", { name: "Remove the link" }).click();
  const ask = page.getByRole("alertdialog", { name: "Remove the link?" });
  await expect(ask).toContainText("Courts you booked on WhatsApp no longer show here. The bookings stay.");
  await ask.getByRole("button", { name: "Keep it" }).click();
  expect(server.removed).toBe(0);

  await sheet(page).getByRole("button", { name: "Remove the link" }).click();
  await ask.getByRole("button", { name: "Remove the link" }).click();
  await expect(page.getByText("WhatsApp is no longer linked.")).toBeVisible();
  await expect(sheet(page).getByRole("link", { name: "Open WhatsApp" })).toBeVisible();
  expect(server.removed).toBe(1);
});

test("offers another try when no code could be made", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL, { refuse: true });
  await open(page);
  await expect(sheet(page).getByText("That did not work.")).toBeVisible();
  server.refuse = false;
  await sheet(page).getByRole("button", { name: "Try again" }).click();
  await expect(sheet(page).getByRole("link", { name: "Open WhatsApp" })).toBeVisible();
});

test("is not in the settings where the site has no WhatsApp", async ({ page, baseURL }) => {
  await setUp(page, baseURL, { available: false });
  await page.goto("/profile");
  await expect(
    page.getByRole("region", { name: "Settings" }).getByRole("button", { name: "Account", exact: true }),
  ).toBeVisible();
  await expect(row(page)).toHaveCount(0);
});
