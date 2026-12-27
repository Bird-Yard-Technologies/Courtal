import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * Your place (COURTAL-140, decision D5): Courtal takes the player's place from the device's location, and
 * a player who does not share it searches for the town or commune. The tests play the backend's place
 * endpoints with page.route and keep the player's place, so what was set shows on Home and Profile.
 */

type PlaceJson = { id: string; name: string; kind: string; county: string; cityId: string; cityName: string };

const BRASOV: PlaceJson = {
  id: "bv",
  name: "Brașov",
  kind: "municipality",
  county: "Brașov",
  cityId: "bv",
  cityName: "Brașov",
};
const FLORESTI: PlaceJson = {
  id: "floresti-cj",
  name: "Florești",
  kind: "commune",
  county: "Cluj",
  cityId: "cluj",
  cityName: "Cluj-Napoca",
};
/** A commune with the same name as Brașov's county town would have, to show why the county is there. */
const BRASOV_ALSO: PlaceJson = {
  id: "brasov-ot",
  name: "Brastavățu",
  kind: "commune",
  county: "Olt",
  cityId: "brasov-ot",
  cityName: "Brastavățu",
};

/** Florești, as the browser reports it. */
const IN_FLORESTI = { latitude: 46.738791, longitude: 23.500972 };
/** Vienna: outside Romania. */
const IN_VIENNA = { latitude: 48.2082, longitude: 16.3738 };

type Server = { place: PlaceJson | null; cityId: string; puts: unknown[]; queries: string[] };

const me = (server: Server) => ({
  id: "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63",
  email: "iarina@example.com",
  emailConfirmedAt: "2026-11-01T10:05:00Z",
  firstName: "Iarina",
  lastName: null,
  cityId: server.cityId,
  place: server.place,
  location: null,
  mainSport: "all",
  language: "en",
  avatarUrl: null,
  sports: [],
  signInMethods: ["email"],
  createdAt: "2026-11-01T10:00:00Z",
});

async function setUp(page: Page): Promise<Server> {
  const server: Server = { place: null, cityId: "cluj", puts: [], queries: [] };
  await page.clock.setFixedTime(new Date("2026-12-10T13:00:00Z"));
  await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: me(server) }));
  await page.route("**/api/v1/auth/csrf", (route: Route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/me/place", (route: Route) => {
    const body = route.request().postDataJSON() as {
      location?: { lat: number; lng: number };
      placeId?: string;
    };
    server.puts.push(body);
    let place: PlaceJson | undefined;
    if (body.location) place = body.location.lat < 48 && body.location.lng > 20 ? FLORESTI : undefined;
    else place = [BRASOV, FLORESTI, BRASOV_ALSO].find((p) => p.id === body.placeId);
    if (!place) {
      return route.fulfill({
        status: 404,
        contentType: "application/problem+json",
        body: JSON.stringify({ type: "https://courtal.app/problems/place-not-found", status: 404 }),
      });
    }
    server.place = place;
    server.cityId = place.cityId;
    return route.fulfill({ json: me(server) });
  });
  await page.route("**/api/v1/places?*", (route: Route) => {
    const q = new URL(route.request().url()).searchParams.get("q") ?? "";
    server.queries.push(q);
    const folded = q.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const items = [BRASOV, BRASOV_ALSO, FLORESTI].filter((p) =>
      p.name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().startsWith(folded.slice(0, 4)),
    );
    return route.fulfill({ json: { items } });
  });
  await page.route("**/api/v1/places/*", (route: Route) => {
    const id = new URL(route.request().url()).pathname.split("/").pop();
    const place = [BRASOV, FLORESTI, BRASOV_ALSO].find((p) => p.id === id);
    return place ? route.fulfill({ json: place }) : route.fulfill({ status: 404, json: {} });
  });
  return server;
}

const SHEET = 'dialog[data-sheet="place"]';
const sheet = (page: Page) => page.locator(SHEET);
const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });
const cityPill = (page: Page, city: string) =>
  page.getByRole("button", { name: `Your city, ${city}. Change your place` });

/** Opens Home, then Your place from the city at the top. */
async function openFromHome(page: Page) {
  await page.goto("/");
  await cityPill(page, "Cluj-Napoca").click();
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
  await expect(sheet(page).getByRole("heading", { name: "Your place" })).toBeVisible();
}

test.describe("Your place", () => {
  test("allowing the location sets the place", async ({ page, context, baseURL }) => {
    const server = await setUp(page);
    await context.grantPermissions(["geolocation"], { origin: baseURL });
    await context.setGeolocation(IN_FLORESTI);
    await openFromHome(page);
    await expectLayoutOk(page, { within: SHEET });
    const results = await new AxeBuilder({ page }).include(SHEET).analyze();
    expect(results.violations).toEqual([]);

    await sheet(page).getByRole("button", { name: "Use my location" }).click();
    await expect(toast(page, "Your place is Florești")).toBeVisible();
    await expect(sheet(page)).toBeHidden();
    // The location goes in the body, rounded by nothing but the browser.
    expect(server.puts).toHaveLength(1);
    expect(server.puts[0]).toMatchObject({
      location: { lat: IN_FLORESTI.latitude, lng: IN_FLORESTI.longitude },
    });
    // Florești belongs to Cluj-Napoca, so Home stays in that city.
    await expect(cityPill(page, "Cluj-Napoca")).toBeVisible();

    await page.goto("/profile");
    await expect(page.getByRole("button", { name: "Change your place, now Florești" })).toBeVisible();
  });

  test("refusing the location shows the search, and searching brasov finds Brașov", async ({ page }) => {
    const server = await setUp(page);
    await openFromHome(page);
    const s = sheet(page);
    await s.getByRole("button", { name: "Use my location" }).click();
    await expect(s.getByText("Your location is off. Search for your town or commune.")).toBeVisible();
    const field = s.getByRole("searchbox", { name: "Town or commune" });
    await expect(field).toBeFocused();
    expect(server.puts).toEqual([]);

    await field.fill("brasov");
    const matches = s.getByRole("list", { name: "Towns and communes" });
    await expect(matches.getByRole("button").first()).toHaveText(/^BrașovBrașov county$/);
    // Each match has its county, so places are told apart.
    await expect(matches).toContainText("Olt county");
    expect(server.queries).toContain("brasov");
    await expectLayoutOk(page, { within: SHEET });

    await matches.getByRole("button", { name: /^Brașov/ }).click();
    await expect(toast(page, "Your place is Brașov")).toBeVisible();
    expect(server.puts).toEqual([{ placeId: "bv" }]);
    await expect(cityPill(page, "Brașov")).toBeVisible();
  });

  test("says so when the location is outside Romania", async ({ page, context, baseURL }) => {
    const server = await setUp(page);
    await context.grantPermissions(["geolocation"], { origin: baseURL });
    await context.setGeolocation(IN_VIENNA);
    await openFromHome(page);
    await sheet(page).getByRole("button", { name: "Use my location" }).click();
    await expect(
      sheet(page).getByText("That location is not in Romania. Search for your town or commune."),
    ).toBeVisible();
    await expect(sheet(page).getByRole("searchbox", { name: "Town or commune" })).toBeFocused();
    expect(server.puts).toHaveLength(1);
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
  });

  test("says when no town or commune has the name", async ({ page }) => {
    await setUp(page);
    await openFromHome(page);
    await sheet(page).getByRole("searchbox", { name: "Town or commune" }).fill("zzzz");
    await expect(sheet(page).getByText("No town or commune has that name.")).toBeVisible();
  });

  test("opens over Home after sign-up, and Profile changes the place", async ({ page }) => {
    await setUp(page);
    // Where a new account lands (enterApp in auth-api.ts).
    await page.goto("/?sheet=place");
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toBeHidden();

    await page.goto("/profile");
    const change = page.getByRole("button", { name: "Change your place, now Cluj-Napoca" });
    await expect(change).toContainText("Change");
    // Everything on Profile is there first: a part that arrives during the check moves what is below it.
    await page.waitForLoadState("networkidle");
    await expectLayoutOk(page);
    await change.click();
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
  });

  test("works with the keyboard", async ({ page }) => {
    const server = await setUp(page);
    await page.goto("/");
    await cityPill(page, "Cluj-Napoca").focus();
    await page.keyboard.press("Enter");
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
    await sheet(page).getByRole("searchbox", { name: "Town or commune" }).focus();
    await page.keyboard.type("brasov");
    await expect(sheet(page).getByRole("button", { name: /^Brașov/ })).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(sheet(page).getByRole("button", { name: /^Brașov/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(toast(page, "Your place is Brașov")).toBeVisible();
    expect(server.puts).toEqual([{ placeId: "bv" }]);
  });
});

test.describe("Where in Find a match", () => {
  test("picks a town from the search for the request, without changing your place", async ({ page }) => {
    const server = await setUp(page);
    await page.goto("/?sheet=find");
    const s = page.locator('dialog[data-sheet="find"]');
    await expect(s).toHaveAttribute("data-state", "open");
    // The city comes from /me: the form is busy until it has loaded.
    await expect(s.locator("[aria-busy]")).toHaveCount(0);
    await expect(s.getByText("Players and courts in this city")).toBeVisible();
    await expect(s.getByText("Near you")).toHaveCount(0);
    await s.getByRole("button", { name: /Cluj-Napoca/ }).click();
    await s.getByRole("searchbox", { name: "Town or commune" }).fill("brasov");
    await s.getByRole("button", { name: /^Brașov/ }).click();
    await expect(s.getByRole("button", { name: /Brașov/ })).toHaveAttribute("aria-expanded", "false");
    await expect(s.getByText("Players and courts in this city")).toBeVisible();
    expect(server.puts).toEqual([]);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="find"]' });
  });
});

test.describe("Your place in Romanian", () => {
  test.use({ locale: "ro-RO" });

  test("searches and sets the place in Romanian", async ({ page }) => {
    await setUp(page);
    await page.goto("/");
    await page.getByRole("button", { name: "Orașul tău, Cluj-Napoca. Schimbă locul" }).click();
    const s = sheet(page);
    await expect(s.getByRole("heading", { name: "Locul tău" })).toBeVisible();
    await s.getByRole("searchbox", { name: "Oraș sau comună" }).fill("brasov");
    await expect(s.getByRole("list", { name: "Orașe și comune" })).toContainText("județul Brașov");
    await s.getByRole("button", { name: /^Brașov/ }).click();
    await expect(toast(page, "Locul tău este Brașov")).toBeVisible();
    await expect(sheet(page)).toBeHidden();
    await expectLayoutOk(page);
  });
});
