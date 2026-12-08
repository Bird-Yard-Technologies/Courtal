import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

const PAGE = "/gallery/cards";

const toast = (page: Page) => page.getByRole("status");
/**
 * A card's name, as a pattern. The commas between its parts are text only screen readers hear; Chrome puts a
 * space before each, which screen readers ignore.
 */
const named = (...parts: string[]) => new RegExp(`^${parts.join(" ?, ")}$`);

const gameCard = (page: Page, title: string) =>
  page.getByRole("main").getByRole("button", { name: new RegExp(`^${title} at `) });

/** An element's box relative to the card it is in. */
async function inCard(card: Locator, selector: string) {
  const [c, e] = await Promise.all([card.boundingBox(), card.locator(selector).first().boundingBox()]);
  return {
    x: e!.x - c!.x,
    y: e!.y - c!.y,
    width: e!.width,
    height: e!.height,
    right: c!.width - (e!.x - c!.x + e!.width),
  };
}

test.describe("cards page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.getByRole("heading", { level: 1, name: "Cards" })).toBeVisible();
  });

  test("passes the layout check", async ({ page }) => {
    await expectLayoutOk(page);
  });

  test("passes axe", async ({ page }) => {
    const results = await new AxeBuilder({ page }).include("main").analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });

  test("shows each card next to the kit's screenshot", async ({ page }) => {
    for (const alt of [
      "Game card in the kit, with Join",
      "Venue card in the kit, with Book online",
      "Online and phone badge in the kit",
      "Join requests in the kit, with Fresh avatars",
      "Your avatar on Profile in the kit",
    ]) {
      const image = page.getByRole("img", { name: alt });
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth), { message: alt })
        .toBeGreaterThan(0);
    }
  });

  test.describe("game card", () => {
    test("is one button named after the game, with the date in full and every word you see", async ({
      page,
    }) => {
      const card = gameCard(page, "Tennis doubles");
      await expect(card).toHaveAccessibleName(
        named(
          "Tennis doubles at Terenuri tenis Clujana, (Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) \\d{1,2} [A-Z][a-z]+, 19:00",
          "3 of 4",
          "Intermediate",
          "Join",
        ),
      );
      await expect(card.getByRole("button")).toHaveCount(0);
    });

    test("has the prototype's sizes and colours", async ({ page, textZoom }) => {
      test.skip(textZoom !== 1, "Sizes grow with the text");
      const card = gameCard(page, "Tennis doubles");
      const style = await card.evaluate((el) => {
        const s = getComputedStyle(el);
        return { radius: s.borderRadius, background: s.backgroundColor, shadow: s.boxShadow };
      });
      expect(style.radius).toBe("24px");
      expect(style.background).toBe("rgb(255, 255, 255)");
      expect(style.shadow).toContain("rgba(15, 46, 42, 0.14) 0px 14px 34px 0px");

      expect(await inCard(card, "img")).toMatchObject({ x: 12, y: 12, width: 60, height: 60 });
      const tile = await inCard(card, '[class*="dateTile"]');
      expect(tile).toMatchObject({ y: 12, width: 50, height: 52, right: 14 });
      const join = await inCard(card, '[class*="join"]');
      expect(join.height).toBe(38);
      expect(Math.round(join.right)).toBe(14);
      const dots = card.locator('[class*="dots"] > span');
      await expect(dots).toHaveCount(4);
      const colours = await dots.evaluateAll((all) =>
        all.map((dot) => getComputedStyle(dot).backgroundColor),
      );
      expect(colours).toEqual([
        "rgb(17, 213, 19)",
        "rgb(17, 213, 19)",
        "rgb(17, 213, 19)",
        "rgba(0, 0, 0, 0)",
      ]);
      expect((await dots.first().boundingBox())!.width).toBe(8);
    });

    test("shows the tag for each state", async ({ page }) => {
      const tags = [
        ["Football 6v6", "Pending", "rgba(15, 46, 42, 0.07)", "rgb(15, 46, 42)"],
        ["Padel doubles", "You're in", "rgb(15, 46, 42)", "rgb(255, 255, 255)"],
        ["Football 5v5", "2 requests", "rgb(17, 213, 19)", "rgb(15, 46, 42)"],
      ] as const;
      for (const [title, label, background, color] of tags) {
        const tag = gameCard(page, title).getByText(label, { exact: true });
        await expect(tag).toBeVisible();
        expect(
          await tag.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color]),
        ).toEqual([background, color]);
      }
      // Your own game with no join requests has no tag.
      await expect(gameCard(page, "Tennis singles")).toHaveAccessibleName(/ ?, 1 of 2 ?, Advanced$/);
    });

    test("opens with the keyboard", async ({ page }) => {
      const card = gameCard(page, "Padel doubles");
      await card.focus();
      expect(await card.evaluate((el) => getComputedStyle(el).outlineColor)).toBe("rgb(17, 213, 19)");
      await page.keyboard.press("Enter");
      await expect(toast(page)).toHaveText("Opens Padel doubles");
    });
  });

  test.describe("venue card", () => {
    test("is one button named by the venue, its sports and booking, with the photo and badge", async ({
      page,
      textZoom,
    }) => {
      const card = page.getByRole("button", {
        name: named("Baza Sportivă Unirea", "Tennis and Football", "Online and phone"),
      });
      expect(await card.evaluate((el) => getComputedStyle(el).borderRadius)).toBe("26px");
      const image = await inCard(card, "img");
      expect(image).toMatchObject({ x: 0, y: 0, height: 150 });
      const badge = await inCard(card, '[class*="booking"]');
      expect(badge).toMatchObject({ x: 12, y: 12 });
      if (textZoom === 1) expect(badge.height).toBe(30);
      expect(
        await card.locator('[class*="booking"]').evaluate((el) => getComputedStyle(el).backdropFilter),
      ).toBe("blur(16px) saturate(1.6)");

      await card.focus();
      await page.keyboard.press("Enter");
      await expect(toast(page)).toHaveText("Opens Baza Sportivă Unirea");
    });
  });

  test.describe("avatars", () => {
    test("come in the prototype's three sizes and three colours", async ({ page, textZoom }) => {
      test.skip(textZoom !== 1, "Sizes grow with the text");
      const sizes = await Promise.all(
        ["Iarina", "Mara", "Ștefan"].map(
          async (name) => (await page.getByRole("img", { name }).boundingBox())!.width,
        ),
      );
      expect(sizes).toEqual([68, 36, 32]);
      const rows = page.getByRole("list", { name: "Players" }).locator("li > span");
      const colours = await rows.evaluateAll((all) =>
        all.map((el) => `${getComputedStyle(el).backgroundColor} ${getComputedStyle(el).color}`),
      );
      expect(colours).toEqual([
        "rgb(17, 213, 19) rgb(15, 46, 42)", // organiser
        "rgb(220, 247, 216) rgb(15, 46, 42)", // other players
        "rgb(220, 247, 216) rgb(15, 46, 42)",
        "rgb(15, 46, 42) rgb(17, 213, 19)", // you
      ]);
      // Next to a written name, an avatar is hidden from screen readers.
      await expect(rows.first()).toHaveAttribute("aria-hidden", "true");
    });
  });
});
