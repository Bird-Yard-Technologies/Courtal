import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import { BRASOV_VENUES, setUpVenues, VENUES, type FakeVenue } from "./venues-fixtures";

/*
 * Venues across the country (COURTAL-141, decision D5): the Courts tab page by page and by distance, the venue
 * search in Organise over the whole country, and the venue map loading the pins of the area on screen. The
 * venues outside Cluj-Napoca are made up for the tests.
 */

const ME = {
  id: "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63",
  email: "iarina@example.com",
  firstName: "Iarina",
  lastName: null,
  cityId: "cluj",
  place: null,
  location: null as { lat: number; lng: number } | null,
  mainSport: "all",
  language: "en",
  avatarUrl: null,
  sports: [{ sportId: "tennis", levelId: "adv", level: 4.6, preferredPositionId: null }],
  signInMethods: ["email"],
  createdAt: "2026-11-01T10:00:00Z",
};

/** Forty-five venues in Cluj-Napoca: three pages. */
const MANY: FakeVenue[] = Array.from({ length: 45 }, (_, i) => ({
  id: `teren-${i}`,
  cityId: "cluj",
  name: `Teren ${String(i + 1).padStart(2, "0")}`,
  shortName: `Teren ${i + 1}`,
  sportIds: ["tennis"],
  location: null,
}));
const BASE = BRASOV_VENUES.find((venue) => venue.id === "racadau")!;
const ORGANISE = 'dialog[data-sheet="organise"]';

async function setUp(page: Page, venues: FakeVenue[], me: Partial<typeof ME> = {}) {
  await page.clock.setFixedTime(new Date("2026-12-10T13:00:00Z"));
  await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: { ...ME, ...me } }));
  return setUpVenues(page, venues);
}

const cards = (page: Page) => page.locator("main ul > li");
const field = (page: Page) => page.locator(ORGANISE).getByRole("combobox", { name: "Venue" });
const options = (page: Page) => page.locator(ORGANISE).getByRole("option");

test.describe("The Courts tab, a page at a time", () => {
  test("counts the whole city, and shows more until the last page", async ({ page }) => {
    const server = await setUp(page, [...MANY, ...BRASOV_VENUES]);
    await page.goto("/courts");
    await expect(page.getByText("45 venues in Cluj-Napoca")).toBeVisible();
    await expect(cards(page)).toHaveCount(20);
    await expectLayoutOk(page);

    const more = page.getByRole("button", { name: "Show more" });
    await more.click();
    await expect(cards(page)).toHaveCount(40);
    await more.press("Enter");
    await expect(cards(page)).toHaveCount(45);
    await expect(more).toHaveCount(0);
    await expect(cards(page).last()).toContainText("Teren 45");

    // A search asks the server, and starts from its first page. The count stays the city's.
    await page.getByRole("searchbox", { name: "Search a venue" }).fill("teren 4");
    await expect(cards(page)).toHaveCount(7);
    await expect(page.getByText("45 venues in Cluj-Napoca")).toBeVisible();
    expect(server.queries.at(-1)!.get("q")).toBe("teren 4");
    expect(server.queries.at(-1)!.get("cursor")).toBeNull();
  });

  test("puts the nearest first when you shared your location, with OpenStreetMap's credit", async ({
    page,
  }) => {
    // At Clujana's courts.
    const here = { lat: 46.789972, lng: 23.611365 };
    const server = await setUp(page, VENUES, { location: here });
    server.near = here;
    await page.goto("/courts");
    await expect(cards(page)).toHaveCount(8);
    await expect(cards(page).first()).toContainText("Terenuri tenis Clujana");
    await expect(cards(page).first()).toContainText("Tennis, 0 km");
    await expect(cards(page).nth(1)).toContainText("Tennis, 2.7 km");
    await expect(page.getByRole("link", { name: /OpenStreetMap contributors/ })).toBeVisible();
    // The location stays with the profile: the list is only asked to sort by it.
    expect(server.queries[0].get("sort")).toBe("distance");
    expect(server.queries[0].toString()).not.toContain("46.7");
    await expectLayoutOk(page);
    const results = await new AxeBuilder({ page }).exclude('nav[aria-label="Main"]').analyze();
    expect(results.violations).toEqual([]);
  });

  test("shows a venue with no sports yet without tags, and leaves it out of the sport chips", async ({
    page,
  }) => {
    await setUp(page, [...VENUES, { ...BASE, cityId: "cluj" }]);
    await page.goto("/courts");
    await expect(cards(page)).toHaveCount(9);
    const card = cards(page).filter({ hasText: "Răcădău" });
    await expect(card.getByRole("button")).toHaveAccessibleName(/^Baza Sportivă Răcădău ?, ?Phone only$/);

    await card.getByRole("button").click();
    const sheet = page.locator('dialog[data-sheet="venue"]');
    await expect(sheet).toHaveAttribute("data-state", "open");
    await expect(sheet.getByRole("list", { name: "Sport" })).toHaveCount(0);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="venue"]' });

    // Organising there keeps the venue, whatever the sport.
    await sheet.getByRole("button", { name: "Organise a game here" }).click();
    await expect(field(page)).toHaveValue("Baza Sportivă Răcădău");
    await page
      .locator(ORGANISE)
      .getByRole("group", { name: "Sport" })
      .getByRole("button", { name: "Football" })
      .click();
    await expect(field(page)).toHaveValue("Baza Sportivă Răcădău");
    await page.keyboard.press("Escape");
    await expect(page.locator(ORGANISE)).toHaveCount(0);

    await page
      .getByRole("group", { name: "Sport" })
      .getByRole("button", { name: "Tennis", exact: true })
      .click();
    await expect(card).toHaveCount(0);
    await expect(cards(page)).toHaveCount(5);
  });
});

test.describe("The venue search, across the country", () => {
  test("finds a venue in another county, and the game goes to its city", async ({ page }) => {
    await setUp(page, [...VENUES, ...BRASOV_VENUES], { mainSport: "tennis" });
    await page.goto("/?sheet=organise");
    const s = page.locator(ORGANISE);
    await expect(s).toHaveAttribute("data-state", "open");

    // The game's city comes first, then the rest of the country, each with its city.
    await field(page).fill("tenis");
    await expect(options(page)).toHaveText([
      /^Best Tenis Club\s*Cluj-Napoca$/,
      /^Clubul de Tenis „Enjoy”\s*Cluj-Napoca$/,
      /^Tenis Club „Ciprian Porumb”\s*Cluj-Napoca$/,
      /^Terenuri tenis Clujana\s*Cluj-Napoca$/,
      /^Tenis Club Tâmpa\s*Brașov$/,
    ]);
    await expectLayoutOk(page, { within: ORGANISE });
    await field(page).fill("tampa");
    await expect(options(page)).toHaveCount(1);
    await field(page).press("ArrowDown");
    await field(page).press("Enter");
    await expect(field(page)).toHaveValue("Tenis Club Tâmpa");
    await expect(s.getByRole("button", { name: /^Brașov/ })).toBeVisible();

    await s.getByRole("group", { name: "Day", exact: true }).getByRole("button").first().click();
    await s.getByRole("button", { name: "19:00" }).click();
    const request = page.waitForRequest((r) => r.url().endsWith("/api/v1/games") && r.method() === "POST");
    await s.getByRole("button", { name: "Create game" }).click();
    expect((await request).postDataJSON()).toMatchObject({ venueId: "tampa", cityId: "bv" });
  });

  test("keeps a venue from a link that the page has not loaded before", async ({ page }) => {
    await setUp(page, [...VENUES, ...BRASOV_VENUES]);
    await page.goto("/?sheet=organise:have:tennis:tampa");
    await expect(field(page)).toHaveValue("Tenis Club Tâmpa");
    await expect(page.locator(ORGANISE).getByRole("button", { name: /^Brașov/ })).toBeVisible();
  });
});

test.describe("The venue map, by area", () => {
  type Area = { south: number; west: number; north: number; east: number };
  const move = (page: Page, area: Area) =>
    page.evaluate((to) => (window as unknown as { __maps: { move(a: Area): void } }).__maps.move(to), area);
  const pins = (page: Page) =>
    page.locator(ORGANISE).getByRole("region", { name: "Map of venues" }).getByRole("button");
  const BRASOV = { south: 45.6, west: 25.5, north: 45.7, east: 25.7 };

  async function openMap(page: Page) {
    await page.goto("/?sheet=organise");
    const s = page.locator(ORGANISE);
    await expect(s).toHaveAttribute("data-state", "open");
    await page.waitForTimeout(500);
    test.skip(
      (await s.locator("[data-venue-map]").count()) === 0,
      "This build has no Google Maps key (NEXT_PUBLIC_GOOGLE_MAPS_KEY), so it has no venue map.",
    );
    await field(page).scrollIntoViewIfNeeded();
    await expect(pins(page)).toHaveCount(4);
  }

  test("loads the pins of the area on screen as it moves, and a tap chooses one", async ({ page }) => {
    const server = await setUp(page, [...VENUES, ...BRASOV_VENUES], { mainSport: "tennis" });
    await openMap(page);
    await expect.poll(() => server.areas.length).toBe(1);

    await move(page, BRASOV);
    await expect(pins(page)).toHaveText(["Tâmpa"]);
    expect(Object.fromEntries(server.areas.at(-1)!)).toEqual({
      south: "45.6",
      west: "25.5",
      north: "45.7",
      east: "25.7",
      sportId: "tennis",
    });
    await expect(page.locator(ORGANISE).getByRole("link", { name: /OpenStreetMap/ })).toBeVisible();

    await pins(page).first().click();
    await expect(field(page)).toHaveValue("Tenis Club Tâmpa");
    await expect(page.locator(ORGANISE).getByRole("button", { name: /^Brașov/ })).toBeVisible();
  });

  test("asks to zoom in when the area is too wide or holds too many venues", async ({ page }) => {
    const server = await setUp(page, [...VENUES, ...BRASOV_VENUES], { mainSport: "tennis" });
    await openMap(page);
    const line = page.locator(ORGANISE).getByText("Zoom in to see every venue here.");
    await expect(line).toHaveCount(0);

    await expect.poll(() => server.areas.length).toBe(1);
    await move(page, { south: 43.6, west: 20.2, north: 48.3, east: 29.7 });
    await expect(line).toBeVisible();
    // Too wide for the API, so it is not asked, and the pins stay.
    expect(server.areas).toHaveLength(1);
    await expect(pins(page)).toHaveCount(4);

    server.truncated = true;
    await move(page, BRASOV);
    await expect(pins(page)).toHaveText(["Tâmpa"]);
    await expect(line).toBeVisible();
    await expectLayoutOk(page, { within: ORGANISE });

    server.truncated = false;
    await move(page, { ...BRASOV, south: 45.61 });
    await expect(line).toHaveCount(0);
  });

  test("keeps the city's pins when the area's cannot be loaded", async ({ page }) => {
    const server = await setUp(page, VENUES, { mainSport: "tennis" });
    server.failPins = 501;
    await openMap(page);
    await expect.poll(() => server.areas.length).toBeGreaterThan(0);
    await move(page, BRASOV);
    await expect.poll(() => server.areas.length).toBeGreaterThan(1);
    await page.waitForTimeout(200);
    await expect(pins(page)).toHaveCount(4);
  });
});
