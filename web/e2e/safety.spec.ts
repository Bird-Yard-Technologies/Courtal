import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * Report and Block (COURTAL-171, decision D29 Q2): on a player's sheet, the report sheet, and the blocked
 * people in Profile's settings. The tests play the backend with page.route and keep who is blocked.
 */

const CRISTI = "5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4";
const ANA = "6c1d2e3f-4a5b-4c6d-9e7f-8091a2b3c4d5";

type Server = { blocked: Set<string>; reports: unknown[]; calls: string[]; reportStatus: number };

async function setUp(page: Page): Promise<Server> {
  const server: Server = { blocked: new Set(), reports: [], calls: [], reportStatus: 201 };
  await page.route("**/api/v1/auth/csrf", (route: Route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/players/*?*", (route: Route) => {
    const userId = new URL(route.request().url()).pathname.split("/").pop()!;
    return route.fulfill({
      json: {
        userId,
        firstName: userId === CRISTI ? "Cristi" : "Ana",
        initial: userId === CRISTI ? "C" : "A",
        sportId: "football",
        level: 5.4,
        levelId: "adv",
        gamesPlayed: 40,
        preferredPositionId: "def",
        blockedByMe: server.blocked.has(userId),
      },
    });
  });
  await page.route("**/api/v1/me/blocks/*", (route: Route) => {
    const userId = new URL(route.request().url()).pathname.split("/").pop()!;
    const method = route.request().method();
    server.calls.push(`${method} ${userId}`);
    if (method === "DELETE") {
      server.blocked.delete(userId);
      return route.fulfill({ status: 204 });
    }
    server.blocked.add(userId);
    return route.fulfill({
      json: { userId, firstName: "Cristi", initial: "C", blockedAt: "2026-12-10T13:00:00Z" },
    });
  });
  await page.route("**/api/v1/me/blocks?*", (route: Route) =>
    route.fulfill({
      json: {
        items: [...server.blocked].map((userId) => ({
          userId,
          firstName: userId === CRISTI ? "Cristi" : "Ana",
          initial: userId === CRISTI ? "C" : "A",
          blockedAt: "2026-12-10T13:00:00Z",
        })),
        nextCursor: null,
      },
    }),
  );
  await page.route("**/api/v1/me/blocks", (route: Route) =>
    route.fulfill({
      json: {
        items: [...server.blocked].map((userId) => ({
          userId,
          firstName: userId === CRISTI ? "Cristi" : "Ana",
          initial: userId === CRISTI ? "C" : "A",
          blockedAt: "2026-12-10T13:00:00Z",
        })),
        nextCursor: null,
      },
    }),
  );
  await page.route("**/api/v1/reports", (route: Route) => {
    server.reports.push(route.request().postDataJSON());
    if (server.reportStatus !== 201) {
      return route.fulfill({
        status: server.reportStatus,
        contentType: "application/problem+json",
        body: JSON.stringify({
          type: "https://courtal.app/problems/too-many-requests",
          status: server.reportStatus,
        }),
      });
    }
    return route.fulfill({
      status: 201,
      json: { id: "2e4a6c8e-0a2c-4e6a-8c0e-2a4c6e8a0c2e", createdAt: "2026-12-10T13:00:00Z" },
    });
  });
  return server;
}

const PLAYER = 'dialog[data-sheet="player"]';
const REPORT = 'dialog[data-sheet="report"]';
const player = (page: Page) => page.locator(PLAYER);
const report = (page: Page) => page.locator(REPORT);
const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });

/** Waits until nothing moves, so sizes are measured after a sheet has finished opening (desktop scales it in). */
async function settled(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length))
    .toBe(0);
}

async function openPlayer(page: Page, userId = CRISTI) {
  await page.goto(`/games?sheet=player:${userId}:football`);
  await expect(player(page)).toHaveAttribute("data-state", "open");
  await expect(player(page).getByRole("button", { name: "Report" })).toBeVisible();
}

test.describe("Report and Block", () => {
  test("reports a player, with a reason and what happened", async ({ page }) => {
    const server = await setUp(page);
    await openPlayer(page);
    await expectLayoutOk(page, { within: PLAYER });
    await player(page).getByRole("button", { name: "Report" }).click();
    await expect(report(page)).toHaveAttribute("data-state", "open");
    await expect(report(page).getByRole("heading", { name: "Report Cristi" })).toBeVisible();
    await settled(page);
    await expectLayoutOk(page, { within: REPORT });
    const results = await new AxeBuilder({ page }).include(REPORT).analyze();
    expect(results.violations).toEqual([]);

    // Nothing chosen yet: it says what is missing.
    await report(page).getByRole("button", { name: "Send report" }).click();
    await expect(report(page).getByText("Choose what is wrong.")).toBeVisible();
    // Something else needs a few words.
    await report(page).getByRole("radio", { name: "Something else" }).check();
    await report(page).getByRole("button", { name: "Send report" }).click();
    await expect(report(page).getByText("Say what happened.")).toBeVisible();
    await expect(report(page).getByRole("textbox", { name: "What happened" })).toBeFocused();
    expect(server.reports).toEqual([]);

    await report(page).getByRole("radio", { name: "Insults, threats or harassment" }).check();
    await report(page)
      .getByRole("textbox", { name: "What happened (optional)" })
      .fill("Kept insulting the other team.");
    await report(page).getByRole("button", { name: "Send report" }).click();
    await expect(
      toast(page, "Report sent. The team reads every report, and Cristi is not told."),
    ).toBeVisible();
    await expect(report(page)).toBeHidden();
    expect(server.reports).toEqual([
      { userId: CRISTI, reason: "harassment", text: "Kept insulting the other team." },
    ]);
  });

  test("says so when too many reports were sent", async ({ page }) => {
    const server = await setUp(page);
    server.reportStatus = 429;
    await openPlayer(page);
    await player(page).getByRole("button", { name: "Report" }).click();
    await report(page).getByRole("radio", { name: "Spam, scams or advertising" }).check();
    await report(page).getByRole("button", { name: "Send report" }).click();
    await expect(toast(page, "Too many reports in a short time. Try again later.")).toBeVisible();
    await expect(report(page)).toHaveAttribute("data-state", "open");
  });

  test("blocks a player after asking, and unblocks them", async ({ page }) => {
    const server = await setUp(page);
    await openPlayer(page);
    await player(page).getByRole("button", { name: "Block" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Block Cristi?" });
    await expect(confirm).toContainText(
      "Cristi can no longer ask to join your games, and you no longer see each other's open games or get matched. Cristi is not told.",
    );
    await confirm.getByRole("button", { name: "Cancel" }).click();
    expect(server.calls).toEqual([]);

    await player(page).getByRole("button", { name: "Block" }).click();
    await confirm.getByRole("button", { name: "Block" }).click();
    await expect(toast(page, "Cristi blocked")).toBeVisible();
    await expect(player(page).getByRole("button", { name: "Unblock" })).toBeVisible();
    await player(page).getByRole("button", { name: "Unblock" }).click();
    await expect(toast(page, "Cristi unblocked")).toBeVisible();
    await expect(player(page).getByRole("button", { name: "Block" })).toBeVisible();
    expect(server.calls).toEqual([`PUT ${CRISTI}`, `DELETE ${CRISTI}`]);
  });

  test("lists the blocked people in Profile, with Unblock", async ({ page }) => {
    const server = await setUp(page);
    server.blocked.add(CRISTI);
    server.blocked.add(ANA);
    await page.goto("/profile");
    // Profile has loaded you before its settings do anything.
    await expect(page.getByRole("button", { name: /^Delete account/ })).toBeEnabled();
    await page.getByRole("button", { name: "Blocked people" }).click();
    const sheet = page.locator('dialog[data-sheet="blocked"]');
    await expect(sheet).toHaveAttribute("data-state", "open");
    const list = sheet.getByRole("list", { name: "Blocked people" });
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="blocked"]' });
    await sheet.getByRole("button", { name: "Unblock Cristi" }).click();
    await expect(toast(page, "Cristi unblocked")).toBeVisible();
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await sheet.getByRole("button", { name: "Unblock Ana" }).focus();
    await page.keyboard.press("Enter");
    await expect(sheet.getByText("You have not blocked anyone.")).toBeVisible();
    expect(server.calls).toEqual([`DELETE ${CRISTI}`, `DELETE ${ANA}`]);
  });
});

test.describe("Report and Block in Romanian", () => {
  test.use({ locale: "ro-RO" });

  test("shows the buttons and the report sheet in Romanian", async ({ page }) => {
    await setUp(page);
    await page.goto(`/games?sheet=player:${CRISTI}:football`);
    await player(page).getByRole("button", { name: "Raportează" }).click();
    await expect(report(page).getByRole("heading", { name: "Raportare: Cristi" })).toBeVisible();
    await expect(report(page).getByRole("radio", { name: "Insulte, amenințări sau hărțuire" })).toBeVisible();
    await settled(page);
    await expectLayoutOk(page, { within: REPORT });
  });
});
