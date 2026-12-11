import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * The Share sheet (COURTAL-61), against the Prism mock server. Prism always returns its Romanian example
 * message, so the tests answer the invite message themselves, in the language asked for.
 */

const GAME_ID = "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a";
const RO_MESSAGE =
  "Fotbal 6v6, sâmbătă la 19:00. Cine vine?\nLa Făget Sport Arena, nivel mediu.\nLipsesc 1 portar, 3 fundași, 2 mijlocași și 3 atacanți.\nIntră aici: courtal.app/g/7KQ2";
const EN_MESSAGE =
  "Football 6v6, Saturday at 19:00. Who's in?\nAt Făget Sport Arena, intermediate level.\nNeed 1 goalkeeper, 3 defenders, 2 midfielders and 3 forwards.\nJoin here: courtal.app/g/7KQ2";

const sheet = (page: Page) => page.locator('dialog[data-sheet="share"]');
const shareButton = (page: Page) => sheet(page).getByRole("button", { name: "Share invite" });
const menu = (page: Page) => sheet(page).getByRole("dialog", { name: /Football 6v6/ });

type Recorded = { copied: string[]; shared: Array<{ text?: string }> };

/**
 * Records what the page copies and shares. `share` is what navigator.share does: "share" works, "cancel"
 * acts as closing the phone's share sheet, and "none" removes it, as on most desktops.
 */
async function setUp(page: Page, baseURL: string | undefined, share: "share" | "cancel" | "none") {
  await page.context().addCookies([{ name: "courtal_session", value: "e2e", url: baseURL! }]);
  await page.addInitScript((mode) => {
    const recorded = { copied: [] as string[], shared: [] as Array<{ text?: string }> };
    (window as unknown as { recorded: typeof recorded }).recorded = recorded;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (text: string) => void recorded.copied.push(text) },
    });
    if (mode === "none") {
      delete (Navigator.prototype as Partial<Navigator>).share;
      delete (Navigator.prototype as Partial<Navigator>).canShare;
    } else {
      Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: async (data: { text?: string }) => {
          if (mode === "cancel") throw new DOMException("Share canceled", "AbortError");
          recorded.shared.push(data);
        },
      });
    }
  }, share);
  await page.route("**/api/v1/games/*/invite-message?*", async (route) => {
    const language = new URL(route.request().url()).searchParams.get("language");
    await route.fulfill({
      json: {
        language,
        link: "https://courtal.app/g/7KQ2",
        text: language === "en" ? EN_MESSAGE : RO_MESSAGE,
      },
    });
  });
}

const recorded = (page: Page) => page.evaluate(() => (window as unknown as { recorded: Recorded }).recorded);

async function openShare(page: Page) {
  await page.goto(`/?sheet=share:${GAME_ID}`);
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
  await expect(sheet(page).getByText("Intră aici: courtal.app/g/7KQ2", { exact: false })).toBeVisible();
  await page.waitForTimeout(500);
}

test.describe("Share sheet", () => {
  test("shows the game, its link and the Romanian message, as in the screenshot", async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL, "share");
    await openShare(page);
    const s = sheet(page);
    await expect(s.getByRole("heading", { name: "Your game is ready." })).toBeAttached();
    await expect(s.getByRole("heading", { name: "Football 6v6" })).toBeVisible();
    await expect(s.getByText(/19:00-20:30$/)).toBeVisible();
    await expect(s.getByText("Făget Sport Arena, Intermediate")).toBeVisible();
    await expect(s.getByText("Need 1 goalkeeper, 3 defenders, 2 midfielders and 3 forwards")).toBeVisible();
    await expect(s.getByText("courtal.app/g/7KQ2", { exact: true })).toBeVisible();
    await expect(s.getByRole("radio", { name: "Romanian" })).toHaveAttribute("aria-checked", "true");
    await expect(s.getByText("Intră aici: courtal.app/g/7KQ2", { exact: false })).toBeVisible();
    // The chat opens from here (chat.spec.ts), and the preview is the invite page (invite.spec.ts).
    await expect(s.getByRole("button", { name: "Open the group chat" })).toBeEnabled();
    await expect(s.getByRole("link", { name: "See what players get" })).toHaveAttribute("href", "/g/7KQ2");
  });

  test("copies the link and shows Copied for a moment", async ({ page, baseURL }) => {
    await setUp(page, baseURL, "share");
    await openShare(page);
    const copy = sheet(page).getByRole("button", { name: "Copy link" });
    await copy.click();
    await expect(sheet(page).getByRole("button", { name: "Copied" })).toHaveText("Copied");
    expect((await recorded(page)).copied).toEqual(["https://courtal.app/g/7KQ2"]);
    await expect(copy).toHaveText("Copy", { timeout: 4000 });
  });

  test("switches the message to English and shares it with the phone's share sheet", async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL, "share");
    await openShare(page);
    const english = page.waitForRequest((r) => r.url().includes("/invite-message?language=en"));
    await sheet(page).getByRole("radio", { name: "English" }).click();
    await english;
    await expect(sheet(page).getByText("Join here: courtal.app/g/7KQ2", { exact: false })).toBeVisible();
    await shareButton(page).click();
    await expect.poll(async () => (await recorded(page)).shared).toEqual([{ text: EN_MESSAGE }]);
    await expect(menu(page)).toHaveCount(0);
  });

  test("does nothing more when you close the phone's share sheet", async ({ page, baseURL }) => {
    await setUp(page, baseURL, "cancel");
    await openShare(page);
    await shareButton(page).click();
    await page.waitForTimeout(300);
    await expect(menu(page)).toBeHidden();
  });

  test("offers WhatsApp, email and Copy message where there is no share sheet", async ({ page, baseURL }) => {
    await setUp(page, baseURL, "none");
    await openShare(page);
    await shareButton(page).click();
    const m = menu(page);
    await expect(m).toBeVisible();
    await expect(m.getByText("courtal.app/g/7KQ2")).toBeVisible();
    const whatsapp = m.getByRole("link", { name: "WhatsApp" });
    await expect(whatsapp).toHaveAttribute("href", `https://wa.me/?text=${encodeURIComponent(RO_MESSAGE)}`);
    await expect(whatsapp).toHaveAttribute("target", "_blank");
    const email = m.getByRole("link", { name: "Email" });
    await expect(email).toHaveAttribute(
      "href",
      /^mailto:\?subject=Football%206v6%2C%20Sat%2019%3A00&body=Fotbal/,
    );

    await m.getByRole("button", { name: "Copy message" }).click();
    await expect(m).toBeHidden();
    await expect(page.getByRole("status").filter({ hasText: "Message copied" })).toBeVisible();
    expect((await recorded(page)).copied).toEqual([RO_MESSAGE]);
  });

  test("closes the menu with Escape or a tap outside, and goes back to Share invite", async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL, "none");
    await openShare(page);
    await shareButton(page).click();
    await expect(menu(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu(page)).toBeHidden();
    await expect(shareButton(page)).toBeFocused();
    await expect(sheet(page)).toHaveAttribute("data-state", "open");

    await shareButton(page).click();
    await expect(menu(page)).toBeVisible();
    await page.mouse.click(10, 10);
    await expect(menu(page)).toBeHidden();
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
  });

  test("fits the screen and passes axe, with the menu open too", async ({ page, baseURL }) => {
    await setUp(page, baseURL, "none");
    await openShare(page);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="share"]' });
    let results = await new AxeBuilder({ page }).include('dialog[data-sheet="share"]').analyze();
    expect(results.violations).toEqual([]);

    await shareButton(page).click();
    await expect(menu(page)).toBeVisible();
    await page.waitForTimeout(500);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="share"] dialog[open]' });
    results = await new AxeBuilder({ page }).include('dialog[data-sheet="share"] dialog[open]').analyze();
    expect(results.violations).toEqual([]);
  });

  test("works with the keyboard", async ({ page, baseURL }) => {
    await setUp(page, baseURL, "none");
    await openShare(page);
    await sheet(page).getByRole("button", { name: "Copy link" }).focus();
    await page.keyboard.press("Enter");
    await expect(sheet(page).getByRole("button", { name: "Copied" })).toBeVisible();
    await sheet(page).getByRole("radio", { name: "Romanian" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(sheet(page).getByRole("radio", { name: "English" })).toHaveAttribute("aria-checked", "true");
    await expect(sheet(page).getByText("Join here:", { exact: false })).toBeVisible();
    await shareButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(menu(page).getByRole("link", { name: "WhatsApp" })).toBeVisible();
    // Safari skips links when tabbing, so go straight to the last item.
    await menu(page).getByRole("button", { name: "Copy message" }).focus();
    await page.keyboard.press("Enter");
    expect((await recorded(page)).copied.at(-1)).toBe(EN_MESSAGE);
  });
});

test.describe("Share sheet in Romanian", () => {
  test.use({ locale: "ro-RO" });

  test("shows the game card in Romanian", async ({ page, baseURL }) => {
    await setUp(page, baseURL, "share");
    await openShare(page);
    const s = sheet(page);
    await expect(s.getByText("Făget Sport Arena, Mediu")).toBeVisible();
    await expect(
      s.getByText("Lipsesc 1 portar, 3 fundași, 2 mijlocași și 3 atacanți", { exact: true }),
    ).toBeVisible();
    await expect(s.getByRole("button", { name: "Copiază linkul" })).toHaveText("Copiază");
    await expect(s.getByRole("button", { name: "Trimite invitația" })).toBeVisible();
  });
});
