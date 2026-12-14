import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { GOOGLE_MAPS_STAND_IN, googleRequests } from "./google";
import { expectLayoutOk } from "./layout";
import { chooseVenue, setUpVenues, VENUES } from "./venues-fixtures";

/*
 * The venue map in Organise (COURTAL-130): Google's map above the venue search, with a pin per venue.
 * No test reaches Google: e2e/google.ts stands in for its map script, draws each pin as a button and keeps
 * what the website asked of the map in `window.__maps`. The venues come from venues-fixtures.ts, and the
 * count of map loads from the Prism mock server unless a test answers it.
 *
 * The map needs a build with a Google Maps key. web/playwright.config.ts gives its build a made-up one;
 * a build without it (CI, until .github/workflows/web.yml sets NEXT_PUBLIC_GOOGLE_MAPS_KEY as well) has no
 * map, and these tests skip.
 */

const ME = {
  id: "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63",
  email: "iarina@example.com",
  firstName: "Iarina",
  lastName: null,
  cityId: "cluj",
  mainSport: "tennis",
  language: "en",
  avatarUrl: null,
  sports: [{ sportId: "tennis", levelId: "adv", level: 4.6, preferredPositionId: null }],
  signInMethods: ["email"],
  createdAt: "2026-11-01T10:00:00Z",
};

const ORGANISE = 'dialog[data-sheet="organise"]';
const CLUJANA = { lat: 46.789972, lng: 23.611365 };
/** The tennis venues that have a location, as the API sorts them. Best Tenis Club has none. */
const TENNIS_PINS = [
  "Baza Sportivă Unirea",
  "Clubul de Tenis „Enjoy”",
  "Tenis Club „Ciprian Porumb”",
  "Terenuri tenis Clujana",
];

type MapLog = { maps: number; calls: [string, unknown][]; pins: string[] };
const mapLog = (page: Page) =>
  page.evaluate(() => (window as unknown as { __maps?: MapLog }).__maps ?? { maps: 0, calls: [], pins: [] });
const callsOf = async (page: Page, name: string) =>
  (await mapLog(page)).calls.filter(([call]) => call === name);

const map = (sheet: Locator) => sheet.getByRole("region", { name: "Map of venues" });
const field = (sheet: Locator) => sheet.getByRole("combobox", { name: "Venue" });

/** The requests that count a map load, in the order they were made among all requests to Google. */
function watch(page: Page) {
  const order: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/api/v1/me/map-loads") order.push(`count ${request.method()}`);
    if (url.hostname === "maps.googleapis.com") order.push("google");
  });
  return order;
}

async function setUp(page: Page) {
  await page.clock.setFixedTime(new Date("2026-12-10T13:00:00Z"));
  await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: ME }));
  return setUpVenues(page);
}

/** Opens Organise and brings the venue step on screen. Skips the test when the build has no map. */
async function openAtVenue(page: Page, path = "/") {
  await page.goto(`${path}?sheet=organise`);
  const sheet = page.locator(ORGANISE);
  await expect(sheet).toHaveAttribute("data-state", "open");
  await page.waitForTimeout(500);
  test.skip(
    (await sheet.locator("[data-venue-map]").count()) === 0,
    "This build has no Google Maps key (NEXT_PUBLIC_GOOGLE_MAPS_KEY), so it has no venue map.",
  );
  await sheet.getByRole("combobox").scrollIntoViewIfNeeded();
  return sheet;
}

test.describe("The venue map in Organise", () => {
  test("counts the load, then shows Google's map with a pin for every venue that has a location", async ({
    page,
  }) => {
    const order = watch(page);
    await setUp(page);
    // Nothing is counted or sent to Google on other screens.
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Organise a game" })).toBeVisible();
    await page.waitForTimeout(300);
    expect(order).toEqual([]);

    const s = await openAtVenue(page);
    await expect(map(s).getByRole("button")).toHaveText(TENNIS_PINS);
    // The backend counted the load before Google was asked for anything, and both happened once.
    expect(order).toEqual(["count POST", "google"]);
    const script = new URL(googleRequests(page).maps[0]);
    expect(script.origin + script.pathname).toBe("https://maps.googleapis.com/maps/api/js");
    expect(Object.fromEntries(script.searchParams)).toMatchObject({
      key: "e2e-maps-key",
      loading: "async",
      language: "en",
      region: "RO",
    });

    // The pins are at our own coordinates, and all of them are in view.
    const log = await mapLog(page);
    expect(log.maps).toBe(1);
    const located = VENUES.filter((v) => v.sportIds.includes("tennis") && v.location);
    expect((await callsOf(page, "fitBounds")).at(-1)![1]).toEqual(located.map((v) => v.location));
    await expect(map(s).getByRole("button", { name: "Terenuri tenis Clujana" })).toHaveAttribute(
      "data-lat",
      String(CLUJANA.lat),
    );

    // Our credit is with the map, and Google's fonts never reach the page.
    const credit = s.getByRole("link", { name: "Venue locations © OpenStreetMap contributors" });
    await expect(credit).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
    expect(googleRequests(page).fonts).toEqual([]);
    expect(await page.locator('link[href*="fonts.googleapis.com"]').count()).toBe(0);

    await expectLayoutOk(page, { within: "dialog[open]" });
    const results = await new AxeBuilder({ page }).include(ORGANISE).analyze();
    expect(results.violations).toEqual([]);
  });

  test("centres on the venue chosen in the search, and stays put for one without a location", async ({
    page,
  }) => {
    await setUp(page);
    const s = await openAtVenue(page);
    await expect(map(s).getByRole("button")).toHaveCount(4);
    expect(await callsOf(page, "panTo")).toEqual([]);

    await chooseVenue(page, ORGANISE, "cluj", "Terenuri tenis Clujana");
    await expect.poll(() => callsOf(page, "panTo")).toEqual([["panTo", CLUJANA]]);
    expect(await callsOf(page, "setCenter")).toEqual([]);

    // Best Tenis Club has no location: it is in the search, has no pin, and the map stays where it is.
    const before = (await mapLog(page)).calls.length;
    await chooseVenue(page, ORGANISE, "best", "Best Tenis Club");
    await page.waitForTimeout(300);
    expect((await mapLog(page)).calls.length).toBe(before);
  });

  test("jumps to the chosen venue with Reduce Motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await setUp(page);
    const s = await openAtVenue(page);
    await expect(map(s).getByRole("button")).toHaveCount(4);
    await chooseVenue(page, ORGANISE, "cluj", "Terenuri tenis Clujana");
    await expect.poll(() => callsOf(page, "setCenter")).toEqual([["setCenter", CLUJANA]]);
    expect(await callsOf(page, "panTo")).toEqual([]);
  });

  test("a tap on a pin chooses that venue", async ({ page }) => {
    await setUp(page);
    const s = await openAtVenue(page);
    await map(s).getByRole("button", { name: "Tenis Club „Ciprian Porumb”" }).click();
    await expect(field(s)).toHaveValue("Tenis Club „Ciprian Porumb”");
    await expect(
      s.getByRole("group", { name: "Day", exact: true }).locator(":scope > fieldset"),
    ).not.toHaveAttribute("disabled");

    await s.getByRole("group", { name: "Day", exact: true }).getByRole("button").first().click();
    await s.getByRole("button", { name: "19:00" }).click();
    const request = page.waitForRequest((r) => r.url().endsWith("/api/v1/games") && r.method() === "POST");
    await s.getByRole("button", { name: "Create game" }).click();
    expect((await request).postDataJSON()).toMatchObject({ venueId: "porumb", customVenueName: null });
  });

  test("shows the new sport's venues on the same map, and the same map when the sheet opens again", async ({
    page,
  }) => {
    const order = watch(page);
    await setUp(page);
    const s = await openAtVenue(page);
    await expect(map(s).getByRole("button")).toHaveText(TENNIS_PINS);

    await s.getByRole("group", { name: "Sport" }).getByRole("button", { name: "Football" }).click();
    await field(s).scrollIntoViewIfNeeded();
    await expect(map(s).getByRole("button")).toHaveText([
      "Baza Sportivă Unirea",
      "CMC, teren sintetic",
      "Făget Sport Arena",
    ]);

    await page.keyboard.press("Escape");
    await expect(s).toHaveCount(0);
    await page.getByRole("button", { name: "Organise a game" }).click();
    await expect(s).toHaveAttribute("data-state", "open");
    await field(s).scrollIntoViewIfNeeded();
    await expect(map(s).getByRole("button")).toHaveCount(3);

    // One map, one counted load and one request to Google for all of it.
    expect((await mapLog(page)).maps).toBe(1);
    expect(order).toEqual(["count POST", "google"]);
  });

  test("when today's map loads are used up, shows the search without the map and never asks Google", async ({
    page,
  }) => {
    const order = watch(page);
    await setUp(page);
    await page.route("**/api/v1/me/map-loads", (route: Route) =>
      route.fulfill({
        status: 429,
        contentType: "application/problem+json",
        headers: { "Retry-After": "3600" },
        json: {
          type: "https://courtal.app/problems/map-limit-reached",
          title: "Map limit reached",
          status: 429,
          detail: "You have used today's map views. Search for a venue instead; the map is back tomorrow.",
        },
      }),
    );
    const s = await openAtVenue(page);
    await expect(s.getByText("The map is back tomorrow. You can still search for your venue.")).toBeVisible();
    await expect(map(s)).toHaveCount(0);
    await expect(s.getByRole("link", { name: /OpenStreetMap/ })).toHaveCount(0);

    // The search works in full without the map.
    await chooseVenue(page, ORGANISE, "enj", "Clubul de Tenis „Enjoy”");
    await expect(
      s.getByRole("group", { name: "Day", exact: true }).locator(":scope > fieldset"),
    ).not.toHaveAttribute("disabled");
    await expectLayoutOk(page, { within: "dialog[open]" });

    // Asked once: changing the sport does not ask again today.
    await s.getByRole("group", { name: "Sport" }).getByRole("button", { name: "Football" }).click();
    await field(s).scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    expect(order).toEqual(["count POST"]);
    expect(googleRequests(page).maps).toEqual([]);
    expect((await mapLog(page)).maps).toBe(0);
  });

  test("shows no map, and counts no load, when no venue of the sport has a location", async ({ page }) => {
    const order = watch(page);
    await page.clock.setFixedTime(new Date("2026-12-10T13:00:00Z"));
    await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: ME }));
    await setUpVenues(
      page,
      VENUES.filter((v) => v.id === "besttenis"),
    );
    const s = await openAtVenue(page);
    await chooseVenue(page, ORGANISE, "b", "Best Tenis Club");
    await page.waitForTimeout(300);
    await expect(map(s)).toHaveCount(0);
    expect(order).toEqual([]);
  });

  test("goes on without the map when Google's script cannot be loaded, or Google refuses the key", async ({
    page,
  }) => {
    await setUp(page);
    await page.route("https://maps.googleapis.com/**", (route) => route.abort());
    const s = await openAtVenue(page);
    await expect(s.locator('[data-venue-map="failed"]')).toHaveCount(1);
    await expect(map(s)).toHaveCount(0);
    await chooseVenue(page, ORGANISE, "enj", "Clubul de Tenis „Enjoy”");

    // A page where the map did load, and Google then says the key is not accepted.
    await page.unroute("https://maps.googleapis.com/**");
    await page.route("https://maps.googleapis.com/**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/javascript",
        body: GOOGLE_MAPS_STAND_IN,
      }),
    );
    const again = await openAtVenue(page);
    await expect(map(again).getByRole("button")).toHaveCount(4);
    await page.evaluate(() => (window as unknown as { gm_authFailure(): void }).gm_authFailure());
    await expect(map(again)).toHaveCount(0);
  });

  test("names the map and the credit in Romanian", async ({ page }) => {
    await setUp(page);
    const s = await openAtVenue(page, "/ro");
    await expect(s.getByRole("region", { name: "Harta locațiilor" }).getByRole("button")).toHaveCount(4);
    await expect(
      s.getByRole("link", { name: "Pozițiile locațiilor © contribuitorii OpenStreetMap" }),
    ).toBeVisible();
    expect(new URL(googleRequests(page).maps[0]).searchParams.get("language")).toBe("ro");
  });
});
