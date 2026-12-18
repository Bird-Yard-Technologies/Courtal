import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { googleRequests } from "./google";
import { expectLayoutOk } from "./layout";
import { ME } from "./profile-fixtures";

/*
 * Google's map behind Welcome and Home (COURTAL-259): from the Maps Embed API, centred on the player, never
 * in the way, and with Google's credit at its bottom edge uncovered. e2e/google.ts stands in for Google.
 */

const frame = (page: Page) => page.locator('iframe[title="Google Maps"]');

/** The map's address, once the page has asked for it. */
async function mapAddress(page: Page) {
  await expect(frame(page)).toHaveAttribute("data-loaded");
  return new URL((await frame(page).getAttribute("src"))!);
}

/** Answers the account with these changes. */
async function account(page: Page, changes: Partial<typeof ME> & { location?: unknown }) {
  await page.route(/\/api\/v1\/me$/, (route) =>
    route.request().method() === "GET" ? route.fulfill({ json: { ...ME, ...changes } }) : route.fallback(),
  );
}

test.describe("The map behind Welcome", () => {
  test.use({ signedIn: false });

  test("is Google's satellite view of Cluj-Napoca, under Abyss, out of the way", async ({ page }) => {
    await page.goto("/welcome");
    const address = await mapAddress(page);
    expect(address.origin + address.pathname).toBe("https://www.google.com/maps/embed/v1/view");
    expect(Object.fromEntries(address.searchParams)).toEqual({
      key: "e2e-maps-key",
      center: "46.7712,23.6236",
      zoom: "13",
      maptype: "satellite",
      language: "en",
      region: "RO",
    });
    expect(googleRequests(page).embeds).toHaveLength(1);

    // Decoration: screen readers skip it, and it takes no taps or keyboard focus.
    const holder = frame(page).locator("..");
    await expect(holder).toHaveAttribute("aria-hidden", "true");
    await expect(holder).toHaveAttribute("inert", "");
    await expect(holder).toHaveCSS("pointer-events", "none");
    // Google's logo and terms, at the map's bottom edge, are not under the shade.
    expect(await holder.evaluate((element) => getComputedStyle(element, "::after").bottom)).toBe("28px");

    await expectLayoutOk(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    // The buttons over it still work.
    await page.getByRole("button", { name: "Get started", exact: true }).click();
    await expect(page.locator('dialog[data-sheet="signup"]')).toHaveAttribute("data-state", "open");
  });

  test("is in Romanian for a Romanian browser", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ locale: "ro-RO", baseURL });
    const page = await context.newPage();
    await page.route("https://www.google.com/maps/embed/**", (route) =>
      route.fulfill({ contentType: "text/html", body: "<!doctype html>" }),
    );
    await page.goto("/welcome");
    expect((await mapAddress(page)).searchParams.get("language")).toBe("ro");
    await context.close();
  });

  test("is centred on the device when the browser already allows it, about a kilometre out", async ({
    page,
    context,
    baseURL,
  }) => {
    await context.grantPermissions(["geolocation"], { origin: baseURL });
    await context.setGeolocation({ latitude: 46.75913, longitude: 23.54772 });
    await page.goto("/welcome");
    const address = await mapAddress(page);
    expect(address.searchParams.get("center")).toBe("46.76,23.55");
    expect(address.searchParams.get("zoom")).toBe("15");
  });
});

test.describe("The map at the top of Home", () => {
  test("is the road map, centred on the location kept on the account", async ({ page }) => {
    await account(page, { location: { lat: 46.78451, lng: 23.61802 } });
    await page.goto("/");
    const address = await mapAddress(page);
    expect(address.searchParams.get("maptype")).toBe("roadmap");
    expect(address.searchParams.get("center")).toBe("46.78,23.62");
    expect(address.searchParams.get("zoom")).toBe("15");

    // It ends above the greeting, and the Paper over it stops short of its bottom edge, so nothing covers
    // Google's credit there.
    const holder = frame(page).locator("..");
    expect(await holder.evaluate((element) => getComputedStyle(element, "::after").bottom)).toBe("28px");
    const map = await holder.boundingBox();
    const greeting = await page.getByText(/^Good (morning|afternoon|evening),/).boundingBox();
    expect(map!.y + map!.height).toBeLessThanOrEqual(greeting!.y);

    await expectLayoutOk(page);
    const results = await new AxeBuilder({ page }).exclude('nav[aria-label="Main"]').analyze();
    expect(results.violations).toEqual([]);
  });

  test("is centred on the player's city without a location", async ({ page }) => {
    await account(page, { cityId: "bv", location: null });
    await page.goto("/");
    const address = await mapAddress(page);
    expect(address.searchParams.get("center")).toBe("45.6427,25.5887");
    expect(address.searchParams.get("zoom")).toBe("13");
  });

  test("prefers the device to the account when the browser already allows it", async ({
    page,
    context,
    baseURL,
  }) => {
    await context.grantPermissions(["geolocation"], { origin: baseURL });
    await context.setGeolocation({ latitude: 47.15852, longitude: 27.60138 });
    await account(page, { location: { lat: 46.78451, lng: 23.61802 } });
    await page.goto("/");
    expect((await mapAddress(page)).searchParams.get("center")).toBe("47.16,27.6");
  });
});
