import AxeBuilder from "@axe-core/playwright";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

// The venue calendar has its own address (decision D31, src/lib/management-host.ts) and is used on
// computers first; phones and tablets come with COURTAL-245. So these tests always use computer sizes,
// and only run in the projects that still differ then: one per browser engine, and text zoom.
const PORT = process.env.E2E_PORT ?? 3100;
const MANAGEMENT = `http://management.localhost:${PORT}`;
const COURTAL = `http://localhost:${PORT}`;

test.use({
  baseURL: MANAGEMENT,
  locale: "ro-RO",
  viewport: { width: 1280, height: 800 },
  isMobile: false,
  hasTouch: false,
});

test.beforeEach(({}, testInfo) => {
  const projects = ["android-large", "desktop", "iphone-kit-size", "text-zoom-200"];
  test.skip(!projects.includes(testInfo.project.name), "Runs at computer sizes, once per browser engine.");
});

test("the management address shows its own pages, and the menu moves between them", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Rezervări | Courtal");
  await expect(page.getByRole("heading", { level: 1, name: "Rezervări" })).toBeVisible();
  const menu = page.getByRole("navigation");
  await expect(menu.getByRole("link", { name: "Rezervări" })).toHaveAttribute("aria-current", "page");

  await menu.getByRole("link", { name: "Setări" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${MANAGEMENT}/settings`);
  await expect(page.getByRole("heading", { level: 1, name: "Setări" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Setări" })).toHaveAttribute("aria-current", "page");
  await expect(menu.getByRole("link", { name: "Rezervări" })).not.toHaveAttribute("aria-current");

  await expectLayoutOk(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("neither address shows the other one's pages", async ({ page }) => {
  // Courtal's pages, on the management address.
  for (const path of ["/games", "/ro/courts", "/welcome"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: "Pagina nu există" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Setări" })).toBeVisible();
  }
  await page.getByRole("link", { name: "Mergi la rezervări" }).click();
  await expect(page).toHaveURL(`${MANAGEMENT}/`);

  // The management pages, on Courtal's address.
  for (const path of ["/management", "/ro/management/settings", "/management/gallery"]) {
    await page.goto(COURTAL + path);
    await expect(page.getByRole("heading", { level: 1, name: "Pagina nu există" })).toBeVisible();
    await expect(page.getByText("Administrare")).toHaveCount(0);
  }
});

test.describe("the shared parts", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/gallery");
  });

  test("the side panel works with the keyboard, and closes with X, Escape and a click outside", async ({
    page,
  }) => {
    const opener = page.getByRole("button", { name: "Rezervare" });
    const panel = page.getByRole("dialog", { name: "Modifică" });
    const open = async () => {
      await opener.focus();
      await page.keyboard.press("Enter");
      await expect(panel.getByLabel("Nume")).toBeFocused();
    };

    await open();
    // The calendar makes room for it, instead of being covered.
    const main = await page.getByRole("heading", { level: 1 }).locator("..").boundingBox();
    const box = await panel.boundingBox();
    expect(main!.x + main!.width).toBeLessThanOrEqual(box!.x + 1);

    const court = panel.getByRole("radiogroup", { name: "Teren" });
    await court.getByRole("radio", { name: "Teren 2" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(court.getByRole("radio", { name: "Teren 3" })).toBeChecked();
    await panel.getByLabel("Ora").selectOption("19:30");
    await expect(panel).toBeVisible();

    await expectLayoutOk(page, { within: '[role="dialog"]' });
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(opener).toBeFocused();

    await open();
    await panel.getByRole("button", { name: "Închide" }).click();
    await expect(panel).toBeHidden();
    await expect(opener).toBeFocused();

    await open();
    await page.getByRole("heading", { level: 1 }).click();
    await expect(panel).toBeHidden();
  });

  test("the small card opens next to its booking, and another booking's replaces it", async ({
    page,
    textZoom,
  }) => {
    const booking = page.getByRole("button", { name: "Ionescu D." });
    const card = page.getByRole("dialog", { name: "Ionescu D." });
    await booking.click();
    await expect(card).toBeFocused();
    const [from, to] = [await booking.boundingBox(), await card.boundingBox()];
    // At 200% text there is no room next to it, and the card only has to be on the screen.
    if (textZoom === 1) expect(to!.x).toBeGreaterThan(from!.x + from!.width);
    expect(to!.x).toBeGreaterThanOrEqual(0);
    expect(to!.x + to!.width).toBeLessThanOrEqual(1280);

    await expectLayoutOk(page, { within: '[role="dialog"]' });
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();
    await expect(booking).toBeFocused();

    // The first card covers the other booking, so the keyboard goes there.
    await booking.click();
    await page.getByRole("button", { name: "Iarina" }).focus();
    await page.keyboard.press("Enter");
    await expect(card).toBeHidden();
    await expect(page.getByRole("dialog", { name: "Iarina" })).toBeVisible();

    await page.getByRole("heading", { level: 1 }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("the message can be taken back", async ({ page }) => {
    await page.getByRole("button", { name: "Arată mesajul" }).click();
    const message = page.getByRole("status").getByText("Teren 4 e în calendar");
    await expect(message).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("status").getByRole("button", { name: "Renunță" }).click();
    await expect(message).toHaveCount(0);
  });
});
