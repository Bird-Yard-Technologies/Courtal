import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

const TABS = [
  { name: "Home", path: "/", title: "Find your game." },
  { name: "Courts", path: "/courts", title: "Courts" },
  { name: "Games", path: "/games", title: "Open games" },
  { name: "Profile", path: "/profile", title: "Profile" },
] as const;

const isDesktop = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
const tabBar = (page: Page) => page.getByRole("navigation", { name: "Main" });
const sampleSheet = (page: Page) => page.locator('dialog[data-sheet="sample"]');

async function openSample(page: Page) {
  await page.getByRole("button", { name: "Open a sample sheet" }).click();
  await expect(sampleSheet(page)).toHaveAttribute("data-state", "open");
  await expect(page).toHaveURL(/\?sheet=sample$/);
  // Let the slide finish before measuring.
  await page.waitForTimeout(500);
}

test.describe("app shell", () => {
  test("moves between the four tabs with the tab bar", async ({ page }) => {
    await page.goto("/");
    for (const tab of [...TABS.slice(1), TABS[0]]) {
      await tabBar(page).getByRole("link", { name: tab.name }).click();
      await expect(page).toHaveURL(tab.path);
      await expect(page.getByRole("heading", { level: 1, name: tab.title })).toBeVisible();
      await expect(tabBar(page).getByRole("link", { name: tab.name })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(tabBar(page).locator('[aria-current="page"]')).toHaveCount(1);
    }
  });

  // The tabs that still have the sample sheet. Home and Games are built (home.spec.ts, games.spec.ts). The
  // stories that build Courts (COURTAL-87) and Profile (COURTAL-90) each remove their own line; the line
  // between them lets the two merge cleanly.
  const sampleSheetTabs: string[] = [];
  // Courts and Profile still show the sample sheet.
  for (const tab of TABS.filter((t) => sampleSheetTabs.includes(t.name))) {
    test(`${tab.name}: opens a sheet on top, keeps both through a reload, and closes it`, async ({
      page,
    }) => {
      await page.goto(tab.path);
      await openSample(page);
      await expectLayoutOk(page, { within: "dialog[open]" });

      await page.reload();
      await expect(sampleSheet(page)).toHaveAttribute("data-state", "open");
      await expect(page.getByRole("heading", { level: 1, name: tab.title })).toBeAttached();
      await expect(tabBar(page).getByRole("link", { name: tab.name })).toHaveAttribute(
        "aria-current",
        "page",
      );

      await page.keyboard.press("Escape");
      await expect(sampleSheet(page)).toHaveCount(0);
      await expect(page).toHaveURL(tab.path);
      await expectLayoutOk(page);
    });
  }

  test("the tabs and Welcome pass axe", async ({ page }) => {
    // Five pages, each scanned whole, Google's map frame included: more than 30 seconds on a busy machine.
    test.slow();
    for (const path of [...TABS.map((tab) => tab.path), "/welcome"]) {
      await page.goto(path);
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations, path).toEqual([]);
    }
  });

  test("Welcome shows the dark map and nothing of the app", async ({ page }) => {
    await page.goto("/welcome");
    await expect(page.getByRole("heading", { level: 1, name: "Courtal" })).toBeVisible();
    await expect(page.getByText("Find your game.")).toBeVisible();
    await expect(tabBar(page)).toHaveCount(0);
    await expectLayoutOk(page);
  });

  test("shows a not-found page with a way back for unknown addresses", async ({ page }) => {
    const response = await page.goto("/no-such-page");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await page.getByRole("link", { name: "Go to Home" }).click();
    await expect(page).toHaveURL("/");
  });

  test("puts the tab bar at the bottom on phones, and the side rail on the left on desktop", async ({
    page,
  }) => {
    await page.goto("/");
    const viewport = page.viewportSize()!;
    const bar = (await tabBar(page).boundingBox())!;
    const column = (await page.locator("main").boundingBox())!;

    if (isDesktop(page)) {
      // The rail: 84 px wide, 16 px from the left, top and bottom.
      expect(bar.x).toBe(16);
      expect(bar.y).toBe(16);
      expect(bar.width).toBe(84);
      expect(bar.height).toBe(viewport.height - 32);
      // The column: 640 px in the middle of the window, clear of the rail.
      expect(column.width).toBe(640);
      expect(column.x).toBe((viewport.width - 640) / 2);
      expect(column.x).toBeGreaterThan(bar.x + bar.width);
    } else {
      // The floating bar: 18 px from the sides, 22 px from the bottom.
      expect(bar.x).toBe(18);
      expect(bar.width).toBe(viewport.width - 36);
      expect(Math.round(bar.y + bar.height)).toBe(viewport.height - 22);
      expect(column.width).toBe(viewport.width);
    }
    await expectLayoutOk(page);
  });

  test("on desktop, moves the column clear of an open side panel", async ({ page }) => {
    test.skip(!isDesktop(page), "Side panels are desktop only.");
    // Organise a game on Home: a real sheet that opens as a side panel, on a screen that is always built.
    await page.goto("/");
    const before = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
    await page.getByRole("button", { name: "Organise a game" }).click();
    const organise = page.locator('dialog[data-sheet="organise"]');
    await expect(organise).toHaveAttribute("data-state", "open");
    await expect(organise).toHaveAttribute("data-desktop", "panel");
    // Let the slide finish before measuring.
    await page.waitForTimeout(500);
    const after = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
    const panel = (await organise.locator("[class*=surface]").boundingBox())!;

    expect(after.x).toBeLessThan(before.x);
    // The column (640 px) now fits between the rail (ends at 100 px) and the panel.
    const columnLeft = after.x - 20;
    expect(columnLeft).toBeGreaterThanOrEqual(100);
    expect(columnLeft + 640).toBeLessThanOrEqual(panel.x);
  });
});

test.describe("languages (decision D4)", () => {
  test("English when the browser is not set to Romanian", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(tabBar(page).getByRole("link")).toHaveText(["Home", "Courts", "Games", "Profile"]);
  });

  test.describe("in a Romanian browser", () => {
    test.use({ locale: "ro-RO" });

    test("Romanian from the first page, at the same addresses", async ({ page }) => {
      await page.goto("/courts");
      await expect(page.locator("html")).toHaveAttribute("lang", "ro");
      await expect(page.getByRole("heading", { level: 1, name: "Terenuri" })).toBeVisible();
      const romanianTabs = page.getByRole("navigation", { name: "Principal" });
      await expect(romanianTabs.getByRole("link")).toHaveText(["Acasă", "Terenuri", "Meciuri", "Profil"]);

      await romanianTabs.getByRole("link", { name: "Meciuri" }).click();
      await expect(page).toHaveURL("/games");
      await expect(page.getByRole("heading", { level: 1, name: "Meciuri deschise" })).toBeVisible();
      await expectLayoutOk(page);
    });

    test("a Romanian not-found page", async ({ page }) => {
      await page.goto("/no-such-page");
      await expect(page.getByRole("heading", { level: 1, name: "Pagina nu există" })).toBeVisible();
    });
  });
});
