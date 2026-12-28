import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * Home (COURTAL-70). Prism always answers with its examples, so the tests answer /me and the open games
 * themselves: /me keeps the main sport a PATCH saved, as the backend does, and the open games follow the
 * sport asked for. Until sign-in exists on the website (COURTAL-54 and 55), the tests set the session cookie.
 */

const ME = {
  id: "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63",
  email: "iarina@example.com",
  firstName: "Iarina",
  lastName: null,
  cityId: "cluj",
  mainSport: "all",
  language: "en",
  avatarUrl: null,
  sports: [],
  signInMethods: ["email"],
  createdAt: "2026-11-01T10:00:00Z",
};

const game = (id: string, title: string, sportId: string, startsAt: string) => ({
  id,
  title,
  sportId,
  formatId: sportId === "tennis" ? "doubles" : "6v6",
  venue:
    sportId === "tennis"
      ? { id: "clujana", name: "Terenuri tenis Clujana" }
      : { id: "faget", name: "Făget Sport Arena" },
  startsAt,
  lengthMinutes: 90,
  levelId: "int",
  filled: 3,
  total: sportId === "tennis" ? 4 : 12,
  publicPositions: [{ positionId: null, open: 1 }],
  organiserFirstName: "Mara",
  myStatus: null,
});

const GAMES = [
  game("1f3a5b7c-9d1e-4f2a-b4c6-8e0f2a4b6c8d", "Tennis doubles", "tennis", "2026-12-09T17:00:00Z"),
  game("9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c", "Football 6v6", "football", "2026-12-10T18:00:00Z"),
  game("2b4d6f8a-0c1e-4a3b-9d5f-7e9a1c3b5d7f", "Tennis singles", "tennis", "2026-12-11T08:00:00Z"),
];

type Sport = { sportId: string; levelId: string | null; preferredPositionId: string | null };
const TENNIS: Sport = { sportId: "tennis", levelId: "int", preferredPositionId: null };

type Server = {
  mainSport: string;
  sportsAsked: string[];
  failSave: boolean;
  games: typeof GAMES;
  /** The sports on your profile. */
  sports: Sport[];
  /** A game you are in. */
  next?: object;
};

/** Signs in, fixes the time at 15:00 in Cluj, and answers /me and the open games. */
async function setUp(page: Page, baseURL: string | undefined, changes: Partial<Server> = {}) {
  const server: Server = {
    mainSport: "all",
    sportsAsked: [],
    failSave: false,
    games: GAMES,
    sports: [TENNIS],
    ...changes,
  };
  await page.context().addCookies([{ name: "courtal_session", value: "e2e", url: baseURL! }]);
  await page.clock.setFixedTime(new Date("2026-12-10T13:00:00Z"));
  await page.route("**/api/v1/me", async (route: Route) => {
    const request = route.request();
    if (request.method() === "PATCH") {
      if (server.failSave) return route.fulfill({ status: 500, json: { status: 500, title: "Error" } });
      server.mainSport = (request.postDataJSON() as { mainSport: string }).mainSport;
    }
    if (request.method() === "GET" || request.method() === "PATCH") {
      return route.fulfill({ json: { ...ME, mainSport: server.mainSport, sports: server.sports } });
    }
    return route.fallback();
  });
  // The Chats inbox has its own tests (chats.spec.ts): here it is empty, so the chat button has no badge.
  await page.route(
    (url) => url.pathname === "/api/v1/chats",
    (route) => route.fulfill({ json: { items: [], nextCursor: null, unreadCount: 0 } }),
  );
  await page.route("**/api/v1/me/games?*", (route: Route) => {
    const role = new URL(route.request().url()).searchParams.get("role");
    return route.fulfill({
      json: { items: role === "joined" && server.next ? [server.next] : [], nextCursor: null },
    });
  });
  await page.route("**/api/v1/open-games?*", async (route: Route) => {
    const sportId = new URL(route.request().url()).searchParams.get("sportId") ?? "all";
    server.sportsAsked.push(sportId);
    const items = server.games.filter((g) => sportId === "all" || g.sportId === sportId);
    await route.fulfill({ json: { items, nextCursor: null } });
  });
  return server;
}

const sportButton = (page: Page) => page.getByRole("button", { name: /^Your main sport:/ });
const menu = (page: Page) => page.getByRole("menu", { name: "Your main sport" });
const carousel = (page: Page) => page.getByRole("region", { name: "Open games near you" }).getByRole("list");
const cardTitles = (page: Page) => carousel(page).getByRole("listitem");

/** Opens Home and waits for the user and the open games. */
async function openHome(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /^(Your main sport|Sportul tău principal):/ })).toBeVisible();
}

test("Home starts with your next game, which opens (COURTAL-331)", async ({ page, baseURL }) => {
  await setUp(page, baseURL, {
    next: {
      ...GAMES[1],
      id: "4d6f8a0c-1e3b-4c5d-8e7f-9a0b1c2d3e4f",
      status: "scheduled",
      myStatus: "accepted",
      waitingRequests: 0,
      myReservePlace: null,
      signUpClosesAt: null,
    },
  });
  await openHome(page);
  const next = page.getByRole("region", { name: "Your next game" });
  await expect(next.getByRole("button", { name: /Football 6v6/ })).toContainText("Făget Sport Arena");
  await expect(cardTitles(page)).toHaveCount(3);
  await expect(page.locator("[data-placeholders]")).toHaveCount(0);
  await expectLayoutOk(page);
  await next.getByRole("button").click();
  await expect(page).toHaveURL(/sheet=game:4d6f8a0c/);
});

test("Home shows grey shapes until the games are there", async ({ page, baseURL }) => {
  await setUp(page, baseURL);
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/api/v1/open-games?*", async (route: Route) => {
    await held;
    await route.fallback();
  });
  await openHome(page);
  await expect(page.locator("[data-placeholders]")).toBeVisible();
  await expect(page.getByRole("region", { name: "Your next game" })).toHaveCount(0);
  answer();
  await expect(cardTitles(page)).toHaveCount(3);
  await expect(page.locator("[data-placeholders]")).toHaveCount(0);
});

test.describe("Home", () => {
  test("shows the greeting, the main sport, the actions and the open games, as in the screenshot", async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL);
    await openHome(page);

    await expect(page.getByText("Cluj-Napoca", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Chats", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Profile", exact: true })).toHaveText("I");
    await expect(page.getByText("Good afternoon, Iarina")).toBeVisible();
    await expect(sportButton(page)).toHaveText(/All sports/);
    await expect(page.getByRole("heading", { level: 1, name: "Find your game." })).toBeVisible();
    await expect(page.getByRole("button", { name: "Find a match" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Organise a game" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Open games near you" })).toBeVisible();
    await expect(cardTitles(page)).toHaveCount(3);
    await expect(
      carousel(page).getByRole("button", {
        name: /^Tennis doubles at Terenuri tenis Clujana, Wednesday 9 December, 19:00/,
      }),
    ).toBeVisible();
    await expectLayoutOk(page);

    // The tab bar is left out: its glass takes the colour of whatever scrolls under it (with large text,
    // the green Find a match button), which axe cannot judge. shell.spec.ts checks it on its own.
    const results = await new AxeBuilder({ page }).exclude('nav[aria-label="Main"]').analyze();
    expect(results.violations).toEqual([]);
  });

  test("asks a new player to add a sport, until they have one", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL, { sports: [] });
    await page.route("**/api/v1/me/stats", (route) =>
      route.fulfill({ json: { gamesPlayed: 0, organised: 0, newPlayers: 0, sports: [] } }),
    );
    await page.route("**/api/v1/me/levels", (route) => route.fulfill({ json: [] }));
    await page.route("**/api/v1/me/sports", (route) => {
      server.sports = (route.request().postDataJSON() as { sports: Sport[] }).sports;
      return route.fulfill({ json: { ...ME, sports: server.sports } });
    });
    await openHome(page);

    const card = page.getByRole("region", { name: "Add a sport" });
    await expect(card).toContainText("Add the sports you play to see games that match you.");
    await expectLayoutOk(page);
    const results = await new AxeBuilder({ page }).exclude('nav[aria-label="Main"]').analyze();
    expect(results.violations).toEqual([]);

    // Closing the sheet without a choice leaves the card: nothing has to be answered.
    await card.getByRole("button", { name: "Add a sport" }).press("Enter");
    const sheet = page.locator('dialog[data-sheet="profile-sport"]');
    await expect(sheet).toHaveAttribute("data-state", "open");
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(card).toBeVisible();

    await card.getByRole("button", { name: "Add a sport" }).click();
    await sheet.getByRole("button", { name: "Football" }).click();
    // The sport's level survey takes the sheet's place, as from Profile; it can wait.
    await expect(page.locator('dialog[data-sheet="level"]')).toHaveAttribute("data-state", "open");
    await page.keyboard.press("Escape");
    await expect(page.locator('dialog[data-sheet="level"]')).toHaveCount(0);
    await expect(card).toHaveCount(0);
    await page.reload();
    await expect(cardTitles(page)).toHaveCount(3);
    await expect(card).toHaveCount(0);
  });

  test("changing the main sport filters the open games and stays after a reload", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    await openHome(page);
    await expect(cardTitles(page)).toHaveCount(3);

    await sportButton(page).click();
    await expect(menu(page)).toBeVisible();
    await expect(menu(page).getByRole("menuitemradio")).toHaveText([
      "All",
      "🎾Tennis",
      "⚽Football",
      "🏐Volleyball",
      "🎾Padel",
      "🏀Basketball",
    ]);
    await expect(menu(page).getByRole("menuitemradio", { name: "All", exact: true })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    // The last one is above the tab bar, also on a short phone (COURTAL-423). Before the layout check, which
    // scrolls the page back to its top.
    const last = menu(page).getByRole("menuitemradio", { name: "Basketball" });
    expect(
      await last.evaluate((item) => {
        const box = item.getBoundingClientRect();
        return item.contains(document.elementFromPoint(box.x + box.width / 2, box.bottom - 4));
      }),
    ).toBe(true);
    await expectLayoutOk(page, { within: '[role="menu"]' });

    await menu(page).getByRole("menuitemradio", { name: "Tennis" }).click();
    await expect(menu(page)).toHaveCount(0);
    await expect(sportButton(page)).toHaveText(/Tennis/);
    await expect(cardTitles(page)).toHaveCount(2);
    await expect(carousel(page)).not.toContainText("Football 6v6");
    await expect.poll(() => server.mainSport).toBe("tennis");

    await page.reload();
    await expect(sportButton(page)).toHaveText(/Tennis/);
    await expect(cardTitles(page)).toHaveCount(2);
    expect(server.sportsAsked).toContain("tennis");

    await sportButton(page).click();
    await expect(menu(page).getByRole("menuitemradio", { name: "Tennis" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  test("Organise a game starts with the main sport chosen on Home", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openHome(page);
    await sportButton(page).click();
    await menu(page).getByRole("menuitemradio", { name: "Basketball" }).click();
    await expect(sportButton(page)).toHaveText(/Basketball/);

    await page.getByRole("button", { name: "Organise a game" }).click();
    const sheet = page.locator('dialog[data-sheet="organise"]');
    await expect(sheet).toHaveAttribute("data-state", "open");
    await expect(
      sheet.getByRole("group", { name: "Sport" }).getByRole("button", { name: "Basketball" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  test("the main sport menu works with the keyboard", async ({ page, baseURL }) => {
    await setUp(page, baseURL, { mainSport: "football" });
    await openHome(page);

    await sportButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(menu(page).getByRole("menuitemradio", { name: "Football" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu(page).getByRole("menuitemradio", { name: "Volleyball" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(menu(page).getByRole("menuitemradio", { name: "Basketball" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu(page).getByRole("menuitemradio", { name: "All", exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu(page)).toHaveCount(0);
    await expect(sportButton(page)).toBeFocused();
    await expect(sportButton(page)).toHaveText(/Football/);

    await page.keyboard.press("ArrowDown");
    await expect(menu(page).getByRole("menuitemradio", { name: "Football" })).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await expect(menu(page)).toHaveCount(0);
    await expect(sportButton(page)).toHaveText(/Tennis/);
    await expect(sportButton(page)).toBeFocused();
  });

  test("a tap outside closes the menu without changing the sport", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openHome(page);
    await sportButton(page).click();
    await expect(menu(page)).toBeVisible();
    // The top left corner, clear of the menu at every size.
    await page.mouse.click(8, 8);
    await expect(menu(page)).toHaveCount(0);
    await expect(sportButton(page)).toHaveText(/All sports/);
  });

  test("goes back to the sport before when saving fails", async ({ page, baseURL }) => {
    await setUp(page, baseURL, { failSave: true });
    await openHome(page);
    await sportButton(page).click();
    await menu(page).getByRole("menuitemradio", { name: "Padel" }).click();
    await expect(page.getByRole("status")).toHaveText("Your main sport could not be saved.");
    await expect(sportButton(page)).toHaveText(/All sports/);
  });

  test("says so when there are no open games", async ({ page, baseURL }) => {
    await setUp(page, baseURL, { games: [] });
    await openHome(page);
    await expect(page.getByText("No open games this week.")).toBeVisible();
    await expect(page.getByRole("region", { name: "Open games near you" }).getByRole("list")).toHaveCount(0);
  });

  test("See all goes to the Games tab", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openHome(page);
    await page.getByRole("link", { name: "See all" }).click();
    await expect(page).toHaveURL("/games");
  });

  test("loads the games again with Try again, and when the connection is back (COURTAL-321)", async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL);
    let failing = true;
    await page.route("**/api/v1/open-games?*", (route: Route) =>
      failing ? route.abort() : route.fallback(),
    );
    await openHome(page);
    const section = page.getByRole("region", { name: "Open games near you" });
    await expect(section.getByText("Open games could not be loaded.")).toBeVisible();
    await expectLayoutOk(page);
    await section.getByRole("button", { name: "Try again" }).click();
    await expect(section.getByText("Open games could not be loaded.")).toBeVisible();

    failing = false;
    await section.getByRole("button", { name: "Try again" }).click();
    await expect(cardTitles(page)).toHaveCount(3);

    // A connection that comes and goes leaves the games on the screen.
    failing = true;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(cardTitles(page)).toHaveCount(3);
    await page.reload();
    await expect(section.getByText("Open games could not be loaded.")).toBeVisible();
    failing = false;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(cardTitles(page)).toHaveCount(3);
  });

  test("asks for the games in the language of the page (COURTAL-321)", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    const asked = page.waitForRequest("**/api/v1/open-games?*");
    await openHome(page);
    expect(await (await asked).headerValue("accept-language")).toBe("en");
  });

  test.describe("with a mouse", () => {
    test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

    test("moves the row of games with its arrows (COURTAL-321)", async ({ page, baseURL }) => {
      await setUp(page, baseURL);
      await openHome(page);
      await expect(cardTitles(page)).toHaveCount(3);
      const next = page.getByRole("button", { name: "Next games" });
      const previous = page.getByRole("button", { name: "Previous games" });
      await expect(previous).toHaveCount(0);
      await expect(cardTitles(page).nth(2)).not.toBeInViewport({ ratio: 0.9 });
      await expect(async () => {
        if (await next.count()) await next.click();
        await expect(next).toHaveCount(0, { timeout: 1000 });
      }).toPass();
      await expect(cardTitles(page).nth(2)).toBeInViewport({ ratio: 0.9 });
      await expect(previous).toBeVisible();
      await expectLayoutOk(page);
    });
  });

  test.describe("with text at 200%", () => {
    test.use({ textZoom: 2, viewport: { width: 360, height: 724 } });

    test("the sport button does not cover the greeting (COURTAL-321)", async ({ page, baseURL }) => {
      await setUp(page, baseURL);
      await openHome(page);
      const words = await page.getByText("Good afternoon, Iarina").evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const { right, bottom } = range.getBoundingClientRect();
        return { right, bottom };
      });
      const button = (await sportButton(page).boundingBox())!;
      expect(button.x >= words.right || button.y >= words.bottom - 1).toBe(true);
      await expectLayoutOk(page);
    });
  });

  test.describe("in a Romanian browser", () => {
    test.use({ locale: "ro-RO" });

    test("greets and labels in Romanian", async ({ page, baseURL }) => {
      await setUp(page, baseURL);
      await openHome(page);
      await expect(page.getByText("Bună ziua, Iarina")).toBeVisible();
      await expect(page.getByRole("heading", { level: 1, name: "Găsește-ți meciul." })).toBeVisible();
      await expect(page.getByRole("button", { name: "Găsește un meci" })).toBeVisible();
      await expect(
        page.getByRole("heading", { level: 2, name: "Meciuri deschise lângă tine" }),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: /^Sportul tău principal:/ })).toHaveText(
        /Toate sporturile/,
      );
      await expectLayoutOk(page);
    });
  });
});
