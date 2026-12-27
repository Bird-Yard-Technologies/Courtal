import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import { ME } from "./profile-fixtures";

/*
 * The map behind Welcome and Home (COURTAL-259, COURTAL-260): behind the whole screen, centred on the player
 * wherever they are, out of the way, and credited. In our cities it is our own drawing of OpenStreetMap's data;
 * anywhere else it is drawn from OpenFreeMap's tiles (here, the stand-in in e2e/openfreemap.ts).
 */

/** Sibiu: no drawing of ours holds it. Its tile at zoom 12 is 2322/1460. */
const SIBIU = { latitude: 45.7983, longitude: 24.1256 };
const TILES_CREDIT = "Map © OpenStreetMap contributors, © OpenMapTiles, OpenFreeMap";

const drawing = (page: Page) => page.locator("img[data-city]");

/**
 * The drawing once it is on screen: its city and its address. It comes after the whole page has loaded,
 * which takes a busy machine's WebKit more than the usual five seconds.
 */
async function shown(page: Page) {
  await expect(drawing(page)).toHaveAttribute("data-loaded", { timeout: 15_000 });
  return {
    city: await drawing(page).getAttribute("data-city"),
    src: (await drawing(page).getAttribute("src"))!,
  };
}

const tiles = (page: Page) => page.locator('canvas[data-source="tiles"]');

/** The tiles asked for, as "zoom/x/y". */
function tilesAsked(page: Page) {
  const asked: string[] = [];
  page.on("request", (request) => {
    const match = /\/(\d+\/\d+\/\d+)\.pbf$/.exec(request.url());
    if (match) asked.push(match[1]);
  });
  return asked;
}

/** The map drawn from tiles, once on screen, with how many colours it shows: more than the land's. */
async function tilesShown(page: Page) {
  await expect(tiles(page)).toHaveAttribute("data-loaded", { timeout: 15_000 });
  return tiles(page).evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    const colours = new Set<number>();
    for (let i = 0; i < data.length; i += 4 * 97)
      colours.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
    return colours.size;
  });
}

/** Answers the account with these changes. */
async function account(page: Page, changes: Partial<typeof ME> & { location?: unknown; place?: unknown }) {
  await page.route(/\/api\/v1\/me$/, (route) =>
    route.request().method() === "GET" ? route.fulfill({ json: { ...ME, ...changes } }) : route.fallback(),
  );
}

/** What the page asked of other websites, other than Google's stand-ins. */
function elsewhere(page: Page, baseURL: string | undefined) {
  const asked: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.origin !== new URL(baseURL!).origin && !/google/.test(url.hostname)) asked.push(url.href);
  });
  return asked;
}

test.describe("The map behind Welcome", () => {
  test.use({ signedIn: false });

  test("is the dark drawing of Cluj-Napoca under Abyss, covering the whole screen, out of the way", async ({
    page,
    baseURL,
  }) => {
    // The page, the drawing, the layout check and a whole-page scan: more than 30 seconds on a busy machine.
    test.slow();
    const asked = elsewhere(page, baseURL);
    await page.goto("/welcome");
    const { city, src } = await shown(page);
    expect(city).toBe("cluj");
    expect(src).toMatch(/cluj-dark/);

    // The whole screen, and the shade over all of it.
    const holder = drawing(page).locator("..");
    const screen = page.viewportSize()!;
    expect(await holder.boundingBox()).toEqual({ x: 0, y: 0, width: screen.width, height: screen.height });
    const box = (await drawing(page).boundingBox())!;
    expect(box.x).toBeLessThanOrEqual(0);
    expect(box.y).toBeLessThanOrEqual(0);
    expect(box.x + box.width).toBeGreaterThanOrEqual(screen.width);
    expect(box.y + box.height).toBeGreaterThanOrEqual(screen.height);
    const shade = await holder.evaluate((element) => {
      const style = getComputedStyle(element, "::after");
      return [style.top, style.right, style.bottom, style.left];
    });
    expect(shade).toEqual(["0px", "0px", "0px", "0px"]);

    // Decoration: screen readers skip it, and it takes no taps or keyboard focus.
    await expect(holder).toHaveAttribute("aria-hidden", "true");
    await expect(holder).toHaveAttribute("inert", "");
    await expect(holder).toHaveCSS("pointer-events", "none");

    // OpenStreetMap is credited, and nothing is asked of another website.
    await expect(page.getByRole("link", { name: "Map © OpenStreetMap contributors" })).toHaveAttribute(
      "href",
      "https://www.openstreetmap.org/copyright",
    );
    expect(asked).toEqual([]);

    await expectLayoutOk(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    // The buttons over it still work.
    await page.getByRole("button", { name: "Get started", exact: true }).click();
    await expect(page.locator('dialog[data-sheet="signup"]')).toHaveAttribute("data-state", "open");
  });

  test("credits OpenStreetMap in Romanian for a Romanian browser", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ locale: "ro-RO", baseURL });
    const page = await context.newPage();
    await page.goto("/welcome");
    await expect(page.getByRole("link", { name: "Hartă © contribuitorii OpenStreetMap" })).toBeVisible();
    await context.close();
  });

  test("is centred on the device when the browser already allows it", async ({ page, context, baseURL }) => {
    await context.grantPermissions(["geolocation"], { origin: baseURL });
    await context.setGeolocation({ latitude: 45.6427, longitude: 25.5887 });
    await page.goto("/welcome");
    expect((await shown(page)).city).toBe("bv");
  });

  test("is drawn from tiles where the device is outside our cities, centred on it, and credited", async ({
    page,
    context,
    baseURL,
  }) => {
    // The page, the tiles, the layout check and a whole-page scan: more than 30 seconds on a busy machine.
    test.slow();
    const asked = tilesAsked(page);
    await context.grantPermissions(["geolocation"], { origin: baseURL });
    await context.setGeolocation(SIBIU);
    await page.goto("/welcome");
    expect(await tilesShown(page)).toBeGreaterThan(1);
    await expect(drawing(page)).toHaveCount(0);
    // Only the tiles under the screen, Sibiu's among them, at zoom 12.
    expect(asked).toContain("12/2322/1460");
    expect(asked.every((tile) => tile.startsWith("12/"))).toBe(true);
    expect(new Set(asked).size).toBeLessThanOrEqual(6);

    const holder = tiles(page).locator("..");
    const screen = page.viewportSize()!;
    expect(await holder.boundingBox()).toEqual({ x: 0, y: 0, width: screen.width, height: screen.height });
    expect(await tiles(page).boundingBox()).toEqual({
      x: 0,
      y: 0,
      width: screen.width,
      height: screen.height,
    });
    await expect(holder).toHaveAttribute("aria-hidden", "true");
    await expect(holder).toHaveAttribute("inert", "");

    await expect(page.getByRole("link", { name: TILES_CREDIT })).toHaveAttribute(
      "href",
      "https://www.openstreetmap.org/copyright",
    );
    await expectLayoutOk(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });

  test("is the plain background when the tiles cannot be loaded", async ({ page, context, baseURL }) => {
    await page.route("https://tiles.openfreemap.org/**", (route) => route.abort());
    await context.grantPermissions(["geolocation"], { origin: baseURL });
    await context.setGeolocation(SIBIU);
    const failures: string[] = [];
    page.on("pageerror", (error) => failures.push(error.message));
    await page.goto("/welcome");
    await expect(tiles(page)).toBeAttached({ timeout: 15_000 });
    await page.waitForTimeout(1000);
    await expect(tiles(page)).not.toHaveAttribute("data-loaded");
    await expect(page.getByRole("link", { name: "Map © OpenStreetMap contributors" })).toBeVisible();
    expect(failures).toEqual([]);
  });
});

test.describe("The map behind Home", () => {
  test("is the light drawing of the account's place, behind the whole screen, solid Paper at the bottom", async ({
    page,
  }) => {
    // As above: more than 30 seconds on a busy machine.
    test.slow();
    await account(page, { cityId: "cluj", location: { lat: 46.7559, lng: 23.5531 } });
    await page.goto("/");
    const { city, src } = await shown(page);
    expect(city).toBe("cluj");
    expect(src).toMatch(/cluj-light/);

    const holder = drawing(page).locator("..");
    const screen = page.viewportSize()!;
    expect(await holder.boundingBox()).toEqual({ x: 0, y: 0, width: screen.width, height: screen.height });
    // Clear at the top, solid Paper at the bottom.
    const fade = await holder.evaluate((element) => getComputedStyle(element, "::after").backgroundImage);
    expect(fade).toContain("rgba(250, 250, 247, 0) 0%");
    expect(fade).toMatch(/rgb\(250, 250, 247\) 90%\)$/);

    await expect(page.getByRole("link", { name: "Map © OpenStreetMap contributors" })).toBeAttached();
    await expectLayoutOk(page);
    const results = await new AxeBuilder({ page }).exclude('nav[aria-label="Main"]').analyze();
    expect(results.violations).toEqual([]);
  });

  test("still covers the whole window with a side panel open", async ({ page }) => {
    test.skip(page.viewportSize()!.width < 1024, "Side panels are desktop only.");
    await page.goto("/");
    await shown(page);
    await page.getByRole("button", { name: "Organise a game" }).click();
    await expect(page.locator('dialog[data-sheet="organise"]')).toHaveAttribute("data-state", "open");

    // The column has moved out of the panel's way, and the map has not moved with it.
    const screen = page.viewportSize()!;
    await expect
      .poll(async () => (await page.locator("main").boundingBox())!.x)
      .toBeLessThan((screen.width - 640) / 2 - 100);
    expect(await drawing(page).locator("..").boundingBox()).toEqual({
      x: 0,
      y: 0,
      width: screen.width,
      height: screen.height,
    });
  });

  test("is the player's city without a location", async ({ page }) => {
    await account(page, { cityId: "iasi", location: null });
    await page.goto("/");
    expect((await shown(page)).city).toBe("iasi");
  });

  test("prefers the device to the account when the browser already allows it", async ({
    page,
    context,
    baseURL,
  }) => {
    await context.grantPermissions(["geolocation"], { origin: baseURL });
    await context.setGeolocation({ latitude: 45.7489, longitude: 21.2087 });
    await account(page, { cityId: "cluj", location: { lat: 46.7559, lng: 23.5531 } });
    await page.goto("/");
    expect((await shown(page)).city).toBe("tm");
  });

  test("is drawn from tiles for an account kept outside our cities", async ({ page }) => {
    await account(page, { cityId: "cluj", location: { lat: SIBIU.latitude, lng: SIBIU.longitude } });
    await page.goto("/");
    expect(await tilesShown(page)).toBeGreaterThan(1);
    await expect(drawing(page)).toHaveCount(0);
    await expect(page.getByRole("link", { name: TILES_CREDIT })).toBeAttached();
  });

  test("is drawn around the town the player picked, without a location", async ({ page }) => {
    const asked = tilesAsked(page);
    const sibiu = { id: "sibiu", name: "Sibiu", kind: "municipality", county: "Sibiu", cityId: "sibiu" };
    const centre = { lat: SIBIU.latitude, lng: SIBIU.longitude };
    await account(page, { cityId: "sibiu", location: null, place: { ...sibiu, cityName: "Sibiu", centre } });
    await page.goto("/");
    expect(await tilesShown(page)).toBeGreaterThan(1);
    expect(asked).toContain("12/2322/1460");
  });

  test("is Cluj-Napoca's for a city it has no drawing of", async ({ page }) => {
    await account(page, { cityId: "oradea", location: null });
    await page.goto("/");
    expect((await shown(page)).city).toBe("cluj");
  });
});
