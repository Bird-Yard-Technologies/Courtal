import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import {
  PADEL_DOUBLES,
  requestOf,
  setUpRequests,
  TENNIS_SINGLES,
  type RequestsServer,
} from "./requests-fixtures";

/*
 * Searching, results and Your requests on Home (COURTAL-84). The tests answer /me (a tennis player with a
 * level of 4.6, and none in the other sports) and the Find a match endpoints themselves, with a stand-in
 * that keeps requests, saves changes and cancels (requests-fixtures.ts). The time is fixed at Thursday 10
 * December 2026, 15:00 in Cluj, so the week runs from Thursday 10 to Wednesday 16.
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

const TENNIS = "5d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const FOOTBALL = "6e2d3c4b-5f6a-4b7c-9d8e-0f1a2b3c4d5e";
const RESULTS = new RegExp(`/\\?request=${TENNIS}$`);

async function setUp(page: Page, start: Parameters<typeof setUpRequests>[1] = {}): Promise<RequestsServer> {
  await page.clock.setFixedTime(new Date("2026-12-10T13:00:00Z"));
  await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: ME }));
  return setUpRequests(page, { requests: [requestOf(TENNIS)], ...start });
}

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const filter = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^${name}: `) });
const menu = (page: Page, name: string) => page.getByRole("menu", { name });
const matches = (page: Page) => page.getByRole("list", { name: "Matches" });
/** The drawings on the page: only the map behind it, not the kit's old one over it (COURTAL-263). */
const maps = (page: Page) => page.locator('img[src*="/media/cluj-"]');
const credit = (page: Page) => page.getByRole("link", { name: "Map © OpenStreetMap contributors" });
const yours = (page: Page) => page.getByRole("region", { name: "Your requests" });
const confirm = (page: Page) => page.getByRole("alertdialog");
const findSheet = (page: Page) => page.locator('dialog[data-sheet="find"]');

async function openResults(page: Page, id = TENNIS) {
  await page.goto(`/?request=${id}`);
  await expect(page.getByText("Request open", { exact: true })).toBeVisible();
}

/** Picks a row of a filter's menu and waits for the save. */
async function pick(page: Page, name: string, option: string | RegExp) {
  const saved = page.waitForResponse((r) => r.request().method() === "PUT");
  await filter(page, name).click();
  await menu(page, name).getByRole("menuitemradio", { name: option }).click();
  await saved;
  await expect(menu(page, name)).toHaveCount(0);
}

test.describe("Find a match: searching and results", () => {
  test("Send request searches over the map, then shows the games that fit", async ({ page }) => {
    // Two screens, each with a whole-page scan: more than 30 seconds on a busy machine.
    test.slow();
    const server = await setUp(page, { requests: [] });
    await page.goto("/");
    await expect(yours(page)).toHaveCount(0);
    await page.getByRole("button", { name: "Find a match" }).click();
    const sheet = findSheet(page);
    await expect(sheet.locator("[aria-busy]")).toHaveCount(0);
    await sheet.getByRole("button", { name: "Saturday 12 December" }).click();
    await sheet.getByRole("button", { name: /^Evening/ }).click();
    await sheet.getByRole("button", { name: "Send request" }).click();

    // Searching: the symbol over the map, the request in one line, with the header and the tab bar.
    await expect(title(page)).toHaveText("Finding your match");
    await expect(sheet).toHaveCount(0);
    // The test browser refuses the location, so the request is for the whole city.
    await expect(page.getByRole("status").filter({ hasText: "Finding your match" })).toContainText(
      "Tennis, level 4.6. Sat in the evening, in Cluj-Napoca",
    );
    await expect(page.getByRole("button", { name: /^Chats/ })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/\\?request=${server.nextId}$`));
    await expect(maps(page)).toHaveCount(1);
    await expect(maps(page)).toHaveAttribute("data-city", "cluj");
    await expect(credit(page)).toBeVisible();
    await expectLayoutOk(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    // Then the results.
    await expect(title(page)).toHaveText("2 matches", { timeout: 10_000 });
    await expect(page.getByText("Request open", { exact: true })).toBeVisible();
    await expect(matches(page).getByRole("listitem")).toHaveCount(2);
    const first = matches(page).getByRole("button", { name: /^Tennis doubles at Terenuri tenis Clujana/ });
    await expect(first).toContainText("3 of 4");
    await expect(first).toContainText("Intermediate");
    await expect(first).toContainText("Join");
    await expect(first).toContainText("19:30");
    await expect(maps(page)).toHaveCount(1);
    await expect(maps(page)).toHaveAttribute("data-city", "cluj");
    await expect(credit(page)).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
    await expectLayoutOk(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    // The back button returns to Home, where the request now is.
    await page.goBack();
    await expect(page.getByRole("button", { name: "Find a match" })).toBeVisible();
    await expect(yours(page).getByRole("link")).toContainText("2 matches, request open");
  });

  test("the symbol stays still with Reduce Motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await setUp(page, { requests: [] });
    await page.goto("/?sheet=find");
    const sheet = findSheet(page);
    await expect(sheet.locator("[aria-busy]")).toHaveCount(0);
    await sheet.getByRole("button", { name: "Saturday 12 December" }).click();
    await sheet.getByRole("button", { name: /^Evening/ }).click();
    await sheet.getByRole("button", { name: "Send request" }).click();
    await expect(title(page)).toHaveText("Finding your match");
    // The sheet has slid away, so what is left to move is the search itself.
    await expect(sheet).toHaveCount(0);
    await expect(page.locator("[class*='symbol']")).toBeVisible();
    const moving = await page.evaluate(
      () => document.getAnimations().filter((animation) => animation.playState === "running").length,
    );
    expect(moving).toBe(0);
    await expect(title(page)).toHaveText("2 matches", { timeout: 10_000 });
  });

  test("Join opens the game sheet and asks no one yet", async ({ page }) => {
    await setUp(page);
    let asked = 0;
    await page.route("**/api/v1/games/*/join-requests", (route: Route) => {
      asked += 1;
      return route.fallback();
    });
    await openResults(page);
    await expect(title(page)).toHaveText("2 matches");
    await matches(page)
      .getByRole("button", { name: /^Tennis singles at Baza Sportivă Unirea/ })
      .click();
    await expect(page).toHaveURL(new RegExp(`sheet=game:${TENNIS_SINGLES.id}$`));
    await expect(page.locator('dialog[data-sheet="game"]')).toHaveAttribute("data-state", "open");
    expect(asked).toBe(0);
  });

  test("with no game that fits, the request stays open and Organise takes its sport, days and times", async ({
    page,
  }) => {
    await setUp(page, { matchesFor: () => [] });
    await openResults(page);
    await expect(title(page)).toHaveText("Still looking");
    await expect(page.getByRole("heading", { name: "No one yet." })).toBeVisible();
    await expect(
      page.getByText(
        "Your request stays open. We'll tell you as soon as someone fits. You can also try another day or time above.",
      ),
    ).toBeVisible();
    await expect(matches(page)).toHaveCount(0);
    await expectLayoutOk(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await page.getByRole("button", { name: "Organise it yourself" }).click();
    const organise = page.locator('dialog[data-sheet="organise"]');
    await expect(organise).toHaveAttribute("data-state", "open");
    await expect(organise.getByRole("button", { name: "Tennis", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(
      organise.getByRole("radiogroup", { name: "Court" }).getByRole("radio", { name: "Find one later" }),
    ).toBeChecked();
    for (const day of ["Thursday 10 December", "Saturday 12 December"]) {
      await expect(organise.getByRole("button", { name: day })).toHaveAttribute("aria-pressed", "true");
    }
    await expect(organise.getByRole("button", { pressed: true, name: /December/ })).toHaveCount(2);
    await expect(organise.getByRole("button", { name: /^Evening/ })).toHaveAttribute("aria-pressed", "true");
    await expect(organise.getByRole("button", { name: /^Morning/ })).toHaveAttribute("aria-pressed", "false");
  });

  test("the dropdowns change the request in place", async ({ page }) => {
    const server = await setUp(page);
    // Your place is in Bucharest and the request in Cluj-Napoca: Where offers the two (decision D5).
    await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: { ...ME, cityId: "buc" } }));
    await openResults(page);
    await expect(title(page)).toHaveText("2 matches");
    await expect(filter(page, "Sport")).toContainText("Tennis");
    await expect(filter(page, "Days")).toContainText("Thu and Sat");
    await expect(filter(page, "Time")).toContainText("Evening");
    await expect(filter(page, "Where")).toContainText("Cluj-Napoca");
    // A request has no level of its own (decision D7), so there is none to change.
    await expect(filter(page, "Level")).toHaveCount(0);

    // Sport: the whole request is saved with the new sport, and its games load.
    await filter(page, "Sport").click();
    await expect(menu(page, "Sport").getByRole("menuitemradio", { name: "Tennis" })).toBeChecked();
    // The open menu covers the games under it, so only the menu is checked.
    await expectLayoutOk(page, { within: '[role="menu"]' });
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.keyboard.press("Escape");
    await pick(page, "Sport", "Padel");
    expect(server.saved.at(-1)).toEqual({
      sportId: "padel",
      cityId: "cluj",
      distanceKm: 5,
      near: { lat: 46.7712, lng: 23.6236 },
      days: ["2026-12-10", "2026-12-12"],
      perDay: false,
      timeWindowIds: ["evening"],
      hoursByDay: [],
    });
    await expect(filter(page, "Sport")).toContainText("Padel");
    await expect(title(page)).toHaveText("1 match");
    await expect(
      matches(page).getByRole("button", { name: new RegExp(`^${PADEL_DOUBLES.title as string} at`) }),
    ).toBeVisible();
    await expect(page).toHaveURL(RESULTS);

    // Days.
    await pick(page, "Days", "This weekend");
    expect(server.saved.at(-1)).toMatchObject({ days: ["2026-12-12", "2026-12-13"], perDay: false });
    await expect(filter(page, "Days")).toContainText("This weekend");
    await filter(page, "Days").click();
    await expect(menu(page, "Days").getByRole("menuitemradio", { name: "This weekend" })).toBeChecked();
    await expect(menu(page, "Days").getByRole("menuitemradio")).toHaveText([
      "Today",
      "Tomorrow",
      "This weekend",
      "This week",
    ]);
    await page.keyboard.press("Escape");

    // Time.
    await pick(page, "Time", /^Morning/);
    expect(server.saved.at(-1)).toMatchObject({ timeWindowIds: ["morning"], perDay: false });
    await expect(filter(page, "Time")).toContainText("Morning");

    // Where: another city has no use for the place the distance was measured from.
    await pick(page, "Where", "Bucharest");
    expect(server.saved.at(-1)).toMatchObject({ cityId: "buc", near: null });
    await expect(filter(page, "Where")).toContainText("Bucharest");
    expect(server.saved).toHaveLength(4);
  });

  test("the dropdowns work with the keyboard", async ({ page }) => {
    const server = await setUp(page);
    await openResults(page);
    await filter(page, "Sport").focus();
    await page.keyboard.press("ArrowDown");
    const sport = menu(page, "Sport");
    await expect(sport.getByRole("menuitemradio", { name: "Tennis" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(sport.getByRole("menuitemradio").last()).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(sport.getByRole("menuitemradio").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(sport).toHaveCount(0);
    await expect(filter(page, "Sport")).toBeFocused();
    expect(server.saved).toHaveLength(0);

    // Enter opens, the arrows move, Enter picks.
    await filter(page, "Time").focus();
    await page.keyboard.press("Enter");
    await expect(menu(page, "Time").getByRole("menuitemradio", { name: /^Evening/ })).toBeFocused();
    await page.keyboard.press("Home");
    const saved = page.waitForResponse((r) => r.request().method() === "PUT");
    await page.keyboard.press("Enter");
    await saved;
    expect(server.saved.at(-1)).toMatchObject({ timeWindowIds: ["anytime"] });
    await expect(filter(page, "Time")).toContainText("Any time");

    // A tap outside closes the menu without a change.
    await filter(page, "Days").click();
    await expect(menu(page, "Days")).toBeVisible();
    await title(page).click();
    await expect(menu(page, "Days")).toHaveCount(0);
    expect(server.saved).toHaveLength(1);
  });

  test("Choose days and hours opens Find a match on the request, and saving searches again", async ({
    page,
  }) => {
    const server = await setUp(page);
    await openResults(page);
    await filter(page, "Days").click();
    await menu(page, "Days").getByRole("menuitem", { name: "Choose days and hours" }).click();
    const sheet = findSheet(page);
    await expect(sheet).toHaveAttribute("data-state", "open");
    await expect(page).toHaveURL(new RegExp(`sheet=find:${TENNIS}$`));
    await expect(sheet.locator("[inert]")).toHaveCount(0);
    await expect(sheet.getByRole("button", { name: "Saturday 12 December" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await sheet.getByRole("button", { name: "Sunday 13 December" }).click();
    await sheet.getByRole("button", { name: "Send request" }).click();
    await expect(title(page)).toHaveText("Finding your match");
    await expect(sheet).toHaveCount(0);
    expect(server.saved.at(-1)).toMatchObject({ days: ["2026-12-10", "2026-12-12", "2026-12-13"] });
    await expect(title(page)).toHaveText("2 matches", { timeout: 10_000 });
    await expect(page).toHaveURL(RESULTS);
    await expect(filter(page, "Days")).toContainText("Thu, Sat and Sun");
  });

  test("a request with hours per day shows them, and a new time replaces them", async ({ page }) => {
    const server = await setUp(page, {
      requests: [
        requestOf(TENNIS, {
          perDay: true,
          timeWindowIds: [],
          hoursByDay: [
            { day: "2026-12-10", hours: [18, 19] },
            { day: "2026-12-12", hours: [9] },
          ],
        }),
      ],
    });
    await page.goto("/");
    await expect(yours(page).getByRole("link")).toContainText("Thu 18-20, Sat 09-10");
    await yours(page).getByRole("link").click();
    await expect(filter(page, "Time")).toContainText("Custom hours");
    await filter(page, "Time").click();
    await expect(menu(page, "Time").getByRole("menuitemradio", { checked: true })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await pick(page, "Time", /^Evening/);
    expect(server.saved.at(-1)).toMatchObject({ perDay: false, timeWindowIds: ["evening"], hoursByDay: [] });
    await expect(filter(page, "Time")).toContainText("Evening");
  });

  test("says when a change could not be saved, and keeps the request as it was", async ({ page }) => {
    const server = await setUp(page);
    await openResults(page);
    server.failNext = 500;
    await pick(page, "Sport", "Padel");
    await expect(page.getByRole("status").filter({ hasText: "could not" })).toHaveText(
      "The request could not be changed. Try again.",
    );
    await expect(filter(page, "Sport")).toContainText("Tennis");
    await expect(title(page)).toHaveText("2 matches");
  });

  test("Cancel request asks first, then returns to Home without the request", async ({ page }) => {
    const server = await setUp(page);
    await openResults(page);
    await page.getByRole("button", { name: "Cancel request" }).click();
    await expect(confirm(page)).toContainText("Cancel this request?");
    await expect(confirm(page)).toContainText("You stop getting matches for it.");
    await confirm(page).getByRole("button", { name: "Keep it" }).click();
    await expect(confirm(page)).toHaveCount(0);
    expect(server.cancelled).toEqual([]);
    await expect(page).toHaveURL(RESULTS);

    await page.getByRole("button", { name: "Cancel request" }).click();
    await confirm(page).getByRole("button", { name: "Cancel request" }).click();
    await expect(page.getByRole("status").filter({ hasText: "cancelled" })).toHaveText("Request cancelled");
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("button", { name: "Find a match" })).toBeVisible();
    await expect(yours(page)).toHaveCount(0);
    expect(server.cancelled).toEqual([TENNIS]);
  });

  test("says when the request could not be cancelled", async ({ page }) => {
    const server = await setUp(page);
    await openResults(page);
    server.failNext = 500;
    await page.getByRole("button", { name: "Cancel request" }).click();
    await confirm(page).getByRole("button", { name: "Cancel request" }).click();
    await expect(page.getByRole("status").filter({ hasText: "could not" })).toHaveText(
      "The request could not be cancelled. Try again.",
    );
    await expect(page).toHaveURL(RESULTS);
    await expect(title(page)).toHaveText("2 matches");
  });

  test("a request that is gone says so and leads back to Home", async ({ page }) => {
    await setUp(page, { requests: [requestOf(TENNIS, { status: "cancelled" })] });
    await page.goto(`/?request=${TENNIS}`);
    await expect(page.getByText("This request was cancelled.")).toBeVisible();
    await expectLayoutOk(page);
    await page.getByRole("main").getByRole("link", { name: "Home" }).click();
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("button", { name: "Find a match" })).toBeVisible();
  });

  test("an unleveled player is told only Beginner games match, and can take the survey from there", async ({
    page,
  }) => {
    await setUp(page, { requests: [requestOf(TENNIS, { level: null })], levelFor: () => null });
    await openResults(page);
    const note = page.getByText("You only match Beginner games until you take the tennis survey.");
    await expect(note).toBeVisible();
    await expectLayoutOk(page);
    await page.getByRole("button", { name: "Take the survey" }).click();
    await expect(page).toHaveURL(/sheet=level:tennis$/);
    await expect(page.locator('dialog[data-sheet="level"]')).toHaveAttribute("data-state", "open");
  });

  test("a player with a level sees no note about Beginner games", async ({ page }) => {
    await setUp(page);
    await openResults(page);
    await expect(title(page)).toHaveText("2 matches");
    await expect(page.getByText(/You only match Beginner games/)).toHaveCount(0);
  });

  test("is in Romanian", async ({ page }) => {
    await setUp(page);
    await page.goto(`/ro?request=${TENNIS}`);
    await expect(title(page)).toHaveText("2 meciuri");
    await expect(page.getByText("Cerere deschisă", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Zile: / })).toContainText("Joi și Sâm");
    await expect(page.getByRole("button", { name: /^Ore: / })).toContainText("Seara");
    await expect(page.getByRole("button", { name: "Anulează cererea" })).toBeVisible();
    await expectLayoutOk(page);
    await page.getByRole("button", { name: "Anulează cererea" }).click();
    await expect(confirm(page)).toContainText("Anulezi această cerere?");
  });
});

test.describe("Your requests on Home", () => {
  test("lists each open request with its sport, level, days, times and matches", async ({ page }) => {
    await setUp(page, {
      requests: [
        requestOf(TENNIS),
        requestOf(FOOTBALL, {
          sportId: "football",
          level: null,
          near: null,
          days: ["2026-12-13"],
          timeWindowIds: ["morning", "evening"],
        }),
      ],
    });
    await page.goto("/");
    const cards = yours(page).getByRole("listitem");
    await expect(cards).toHaveCount(2);
    await expect(cards.nth(0).getByRole("link")).toHaveText(
      /Tennis, level 4\.6\s*Thu and Sat in the evening, in Cluj-Napoca\s*2 matches, request open/,
    );
    await expect(cards.nth(1).getByRole("link")).toHaveText(
      /Football, unleveled\s*Sun in the morning or in the evening, in Cluj-Napoca\s*Request open, no match yet/,
    );
    await expect(
      cards.nth(1).getByRole("button", { name: "Cancel the request for Football, unleveled" }),
    ).toBeVisible();
    // It sits between the two main buttons and the open games.
    const order = await page.evaluate(() =>
      [...document.querySelectorAll("main h2")].map((heading) => heading.textContent),
    );
    expect(order.indexOf("Your requests")).toBeLessThan(order.indexOf("Open games near you"));
    await expectLayoutOk(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    // Tapping a request opens its results.
    await cards.nth(0).getByRole("link").click();
    await expect(page).toHaveURL(RESULTS);
    await expect(title(page)).toHaveText("2 matches");
    // Straight to the results: the search shows only after sending.
    await expect(page.getByText("Finding your match")).toHaveCount(0);
  });

  test("Cancel asks first, and the request leaves Home", async ({ page }) => {
    const server = await setUp(page);
    await page.goto("/");
    const cancel = yours(page).getByRole("button", { name: "Cancel the request for Tennis, level 4.6" });
    await cancel.click();
    await expect(confirm(page)).toContainText("Cancel this request?");
    await confirm(page).getByRole("button", { name: "Keep it" }).click();
    await expect(yours(page).getByRole("listitem")).toHaveCount(1);
    expect(server.cancelled).toEqual([]);

    await cancel.click();
    await confirm(page).getByRole("button", { name: "Cancel request" }).click();
    await expect(page.getByRole("status").filter({ hasText: "cancelled" })).toHaveText("Request cancelled");
    await expect(yours(page)).toHaveCount(0);
    expect(server.cancelled).toEqual([TENNIS]);
    await expect(page).toHaveURL("/");
  });

  test("keeps the request when cancelling fails", async ({ page }) => {
    const server = await setUp(page);
    await page.goto("/");
    server.failNext = 500;
    await yours(page)
      .getByRole("button", { name: /^Cancel the request/ })
      .click();
    await confirm(page).getByRole("button", { name: "Cancel request" }).click();
    await expect(page.getByRole("status").filter({ hasText: "could not" })).toHaveText(
      "The request could not be cancelled. Try again.",
    );
    await expect(yours(page).getByRole("listitem")).toHaveCount(1);
  });

  test("is not shown without a request, and says when the requests could not be loaded", async ({ page }) => {
    await setUp(page, { requests: [] });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Open games near you" })).toBeVisible();
    await expect(yours(page)).toHaveCount(0);

    let fail = true;
    await page.route(/\/api\/v1\/me\/match-requests(\?.*)?$/, (route: Route) =>
      fail ? route.fulfill({ status: 500, json: {} }) : route.fallback(),
    );
    await page.reload();
    await expect(yours(page)).toContainText("Your requests could not be loaded.");
    await expectLayoutOk(page);
    fail = false;
    await yours(page).getByRole("button", { name: "Try again" }).click();
    await expect(yours(page)).toHaveCount(0);
  });

  test("is in Romanian", async ({ page }) => {
    await setUp(page);
    await page.goto("/ro");
    const region = page.getByRole("region", { name: "Cererile tale" });
    await expect(region.getByRole("link")).toHaveText(
      /Tenis, nivel 4,6\s*Joi și Sâm seara, în Cluj-Napoca\s*2 meciuri, cerere deschisă/,
    );
    await expect(
      region.getByRole("button", { name: "Anulează cererea pentru Tenis, nivel 4,6" }),
    ).toBeVisible();
    await expectLayoutOk(page);
  });
});
