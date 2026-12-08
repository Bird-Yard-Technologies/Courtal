import { ALL_TOKENS, TEXT_STYLES } from "../src/app/[lang]/gallery/tokens/tokens";
import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

test.describe("design tokens page", () => {
  test("shows every token and text style, and fits the screen", async ({ page }) => {
    await page.goto("/gallery/tokens");
    await expect(page.getByRole("heading", { level: 1, name: "Design tokens" })).toBeVisible();

    for (const name of ALL_TOKENS) {
      await expect(page.locator(`[data-token-value="${name}"]`).first(), name).not.toBeEmpty();
    }
    for (const style of TEXT_STYLES) {
      await expect(page.locator(`[data-text-style="${style.className}"]`)).toHaveText(style.sample);
    }

    await expectLayoutOk(page);
  });

  test("blurs what is behind the glass", async ({ page }) => {
    // The CSS minifier once dropped backdrop-filter when the prefixed property came after it.
    await page.goto("/gallery/tokens");
    const filters = await page.evaluate(() =>
      [".glass", ".glass-sheet"].map((c) => getComputedStyle(document.querySelector(c)!).backdropFilter),
    );
    expect(filters).toEqual(["blur(20px) saturate(1.8)", "blur(30px) saturate(1.8)"]);
  });

  test("serves Outfit from the website itself, never from Google", async ({ page }) => {
    const fontRequests: string[] = [];
    page.on("request", (request) => {
      if (request.resourceType() === "font" || /fonts\.(googleapis|gstatic)\.com/.test(request.url())) {
        fontRequests.push(request.url());
      }
    });

    await page.goto("/gallery/tokens");
    await page.evaluate(() => document.fonts.ready);

    // Browsers only download the weights a page uses, so load each one on purpose.
    const weights = await page.evaluate(async () => {
      const result: Record<string, boolean> = {};
      for (const weight of ["400", "500", "600", "700"]) {
        const faces = await document.fonts.load(`${weight} 16px Outfit`, "Courtal ăâîșț");
        result[weight] = faces.some((face) => /outfit/i.test(face.family) && face.weight === weight);
      }
      return result;
    });
    expect(weights).toEqual({ "400": true, "500": true, "600": true, "700": true });

    const family = await page.locator("body").evaluate((el) => getComputedStyle(el).fontFamily);
    expect(family).toMatch(/outfit/i);

    expect(fontRequests.length).toBeGreaterThan(0);
    const origin = new URL(page.url()).origin;
    for (const url of fontRequests) expect(new URL(url).origin, url).toBe(origin);
  });

  test("drops motion to almost nothing when the user asks for less", async ({ page }) => {
    // In milliseconds. The built CSS may write 0.45s as .45s.
    const duration = async (name: string) => {
      const value = await page.evaluate(
        (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(),
        name,
      );
      const [, number, unit] = value.match(/^([\d.]+)(ms|s)$/) ?? [];
      return unit === "s" ? Number(number) * 1000 : Number(number);
    };

    await page.goto("/gallery/tokens");
    expect(await duration("--duration-sheet")).toBe(450);
    expect(await duration("--duration-switch")).toBe(220);

    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await duration("--duration-sheet")).toBe(0.01);
    expect(await duration("--duration-switch")).toBe(0.01);
  });

  test("is light mode only, even when the device is dark", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/gallery/tokens");
    const background = await page.locator("body").evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(background).toBe("rgb(250, 250, 247)");
  });
});
