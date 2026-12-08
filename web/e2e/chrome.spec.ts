import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

const PAGE = "/gallery/chrome";

const isDesktop = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
const toast = (page: Page) => page.getByRole("status");
const alert = (page: Page) => page.getByRole("alertdialog");

/** Presses Tab until `name` has focus, and fails if it never does. */
async function tabTo(page: Page, name: string) {
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => document.activeElement?.textContent?.trim());
    if (focused === name) return;
  }
  throw new Error(`Tab never reached "${name}"`);
}

async function openDemoSheet(page: Page) {
  await page.getByRole("button", { name: "Open a sheet" }).click();
  await expect(page.locator('dialog[data-sheet="chrome-demo"]')).toHaveAttribute("data-state", "open");
  await page.waitForTimeout(500);
}

test.describe("chrome", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(PAGE);
  });

  test("passes the layout check", async ({ page }) => {
    await expectLayoutOk(page);
  });

  test("passes axe", async ({ page }) => {
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });

  test("shows each piece next to the kit's screenshot", async ({ page }) => {
    for (const alt of [
      "Home header in the kit",
      "Something not working? pill in the kit",
      "Tab bar in the kit with Games selected",
    ]) {
      const image = page.getByRole("img", { name: alt });
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    }
  });

  test.describe("toast", () => {
    test("shows at the top, is announced, and goes after about 2 seconds", async ({ page }) => {
      await page.getByRole("button", { name: "Game created" }).click();
      await expect(toast(page)).toHaveText("Game created. Your group chat is ready.");
      const box = (await toast(page).locator("> div").boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(50);
      expect(box.y).toBeLessThan(80);
      const viewport = page.viewportSize()!;
      expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThan(2);
      expect(box.x).toBeGreaterThanOrEqual(16);
      await expect(toast(page).locator("> div")).toBeVisible();
      await expect(toast(page).locator("> div")).toBeHidden({ timeout: 3000 });
    });

    test("is Abyss at 82% with blur and white text", async ({ page }) => {
      await page.getByRole("button", { name: "Game link copied" }).click();
      const style = await toast(page)
        .locator("> div")
        .evaluate((el) => {
          const s = getComputedStyle(el);
          return { background: s.backgroundColor, color: s.color, filter: s.backdropFilter };
        });
      expect(style).toEqual({
        background: "rgba(15, 46, 42, 0.82)",
        color: "rgb(255, 255, 255)",
        filter: "blur(20px) saturate(1.6)",
      });
    });

    test("stays above an open sheet", async ({ page }) => {
      await openDemoSheet(page);
      await page.getByRole("dialog").getByRole("button", { name: "Show a toast" }).click();
      const inSheet = page.locator('dialog[data-sheet="chrome-demo"] [role="status"]');
      await expect(inSheet).toHaveText("Game link copied");
      await expect(inSheet.locator("> div")).toBeVisible();
    });
  });

  test.describe("confirm dialog", () => {
    test("works with the keyboard alone", async ({ page }) => {
      await tabTo(page, "Leave game");
      await page.keyboard.press("Enter");

      const dialog = page.getByRole("alertdialog", { name: "Leave this game?" });
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText("Mara gets a message and your spot opens up.");
      // Focus starts on the neutral button, and stays in the dialog.
      await expect(dialog.getByRole("button", { name: "Stay" })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(dialog.getByRole("button", { name: "Leave" })).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(dialog.getByRole("button", { name: "Stay" })).toBeFocused();

      // Escape is the neutral button, and focus goes back to the opener.
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(page.getByRole("button", { name: "Leave game" })).toBeFocused();

      // Enter on the action does it.
      await page.keyboard.press("Enter");
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await expect(dialog).toBeHidden();
      await expect(toast(page)).toHaveText("You left the game");
      await expect(page.getByRole("button", { name: "Leave game" })).toBeFocused();
    });

    test("has the neutral button and the action in danger red", async ({ page, textZoom }) => {
      await page.getByRole("button", { name: "Cancel game" }).click();
      const dialog = page.getByRole("alertdialog", { name: "Cancel this game?" });
      await expect(dialog).toContainText("Everyone who joined gets a message.");
      const colours = await Promise.all(
        ["Keep it", "Cancel game"].map((name) =>
          dialog.getByRole("button", { name }).evaluate((el) => getComputedStyle(el).color),
        ),
      );
      expect(colours).toEqual(["rgb(15, 46, 42)", "rgb(196, 18, 47)"]);
      const box = (await dialog.boundingBox())!;
      // 284 px, as in the prototype; with larger text it grows, up to 16 px from the screen's edges.
      if (textZoom === 1) expect(Math.round(box.width)).toBe(284);
      else expect(box.width).toBeLessThanOrEqual(page.viewportSize()!.width - 32);
      await expectLayoutOk(page, { within: 'dialog[role="alertdialog"]' });
    });

    test("ignores a tap outside, as on iOS", async ({ page }) => {
      await page.getByRole("button", { name: "Cancel request" }).click();
      await expect(alert(page)).toBeVisible();
      await page.mouse.click(5, 5);
      await expect(alert(page)).toBeVisible();
      await alert(page).getByRole("button", { name: "Keep it" }).click();
      await expect(alert(page)).toBeHidden();
      await expect(toast(page).locator("> div")).toHaveCount(0);
    });

    test("opens above a sheet", async ({ page }) => {
      await openDemoSheet(page);
      await page.getByRole("dialog").getByRole("button", { name: "Cancel game" }).click();
      await alert(page).getByRole("button", { name: "Cancel game" }).click();
      await expect(alert(page)).toBeHidden();
      await expect(toast(page)).toHaveText("Game cancelled. Your players get a message.");
    });
  });

  test.describe("tab bar", () => {
    test("floats 18 px from the sides and 22 px from the bottom, 64 px high", async ({ page }) => {
      const nav = page.getByRole("navigation", { name: "Main" });
      const box = (await nav.boundingBox())!;
      const viewport = page.viewportSize()!;
      expect(box.height).toBeGreaterThanOrEqual(64);
      expect(Math.round(viewport.height - (box.y + box.height))).toBe(22);
      if (viewport.width <= 640) {
        expect(Math.round(box.x)).toBe(18);
        expect(Math.round(viewport.width - (box.x + box.width))).toBe(18);
      } else {
        expect(Math.round(box.width)).toBe(604);
        expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThan(1);
      }
      expect(await nav.evaluate((el) => getComputedStyle(el).borderRadius)).toBe("32px");
      expect(await nav.evaluate((el) => getComputedStyle(el).backdropFilter)).toBe(
        "blur(20px) saturate(1.8)",
      );
    });

    test("marks the current tab and moves the mark on a tap", async ({ page }) => {
      const games = page.getByRole("link", { name: "Games" });
      await expect(games).toHaveAttribute("aria-current", "page");
      await page.getByRole("link", { name: "Courts" }).click();
      await expect(page.getByRole("link", { name: "Courts" })).toHaveAttribute("aria-current", "page");
      await expect(games).not.toHaveAttribute("aria-current");
      const colours = await Promise.all(
        ["Courts", "Games"].map((name) =>
          page.getByRole("link", { name }).evaluate((el) => getComputedStyle(el).color),
        ),
      );
      expect(colours).toEqual(["rgb(15, 46, 42)", "rgb(95, 113, 109)"]);
    });

    test("works with the keyboard", async ({ page, browserName }) => {
      // Safari skips links on Tab unless the user turns that on in its settings, so in WebKit the test
      // moves focus to the link itself and checks Enter.
      if (browserName === "webkit") await page.getByRole("link", { name: "Home" }).focus();
      else await tabTo(page, "Home");
      await page.keyboard.press("Enter");
      await expect(page.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    });
  });

  test.describe("header pills", () => {
    test("name the chat button with the unread count", async ({ page }) => {
      const chats = page.getByRole("button", { name: "Chats, 1 unread" });
      await expect(chats).toContainText("1");
      await chats.click();
      await expect(page.getByRole("button", { name: "Chats", exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Profile" }).click();
      await expect(page.getByRole("link", { name: "Profile" })).toHaveAttribute("aria-current", "page");
    });

    test("draw 40 px circles inside 44 px buttons", async ({ page, textZoom }) => {
      test.skip(textZoom !== 1, "The circles grow with the text");
      for (const name of ["Chats, 1 unread", "Profile"]) {
        const button = page.getByRole("button", { name });
        const circle = (await button.locator("> span").boundingBox())!;
        const target = (await button.boundingBox())!;
        expect(Math.round(circle.width)).toBe(40);
        expect(Math.round(target.width)).toBe(44);
        expect(Math.round(target.height)).toBe(44);
      }
    });
  });

  test.describe("corner slot", () => {
    test("holds the pill in the top right corner", async ({ page, textZoom }) => {
      const pill = page.getByRole("button", { name: "Something not working?" });
      const shape = (await pill.locator("> span").boundingBox())!;
      const viewport = page.viewportSize()!;
      expect(Math.round(shape.y)).toBe(12);
      expect(Math.round(viewport.width - (shape.x + shape.width))).toBe(14);
      if (textZoom === 1) expect(Math.round(shape.height)).toBe(26);
      expect((await pill.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    });

    test("stays above an open sheet and keeps working there", async ({ page }) => {
      await openDemoSheet(page);
      const pill = page
        .locator('dialog[data-sheet="chrome-demo"]')
        .getByRole("button", { name: "Something not working?" });
      await expect(pill).toBeVisible();
      await pill.click();
      await expect(page.locator('dialog[data-sheet="report"]')).toHaveAttribute("data-state", "open");
      await expect(page.getByRole("dialog", { name: "Something not working?" })).toBeVisible();
    });

    test("moves to the left of a desktop side panel", async ({ page }) => {
      test.skip(!isDesktop(page), "Desktop only");
      await openDemoSheet(page);
      const pill = page.getByRole("button", { name: "Something not working?" });
      const panel = (await page.locator('dialog[data-sheet="chrome-demo"] > div').nth(1).boundingBox())!;
      const box = (await pill.boundingBox())!;
      expect(box.x + box.width).toBeLessThan(panel.x);
    });
  });
});
