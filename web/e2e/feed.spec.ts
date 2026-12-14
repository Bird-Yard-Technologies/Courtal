import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * What's happening on Home (COURTAL-96, decision D10): the open games that match your profile in a row,
 * then the achievements with Cheer. The tests answer the feed themselves and keep the cheers, as the
 * backend does, so a cheer is still there after a reload.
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

type Item = {
  id: string;
  kind: "achievement";
  at: string;
  sportId: string | null;
  person: { userId: string; firstName: string; initial: string; isMe: boolean };
  badge: { id: string; title: string; iconPath: string };
  title: string;
  subtitle: string | null;
  cheers: number;
  cheeredByMe: boolean;
};

const achievement = (
  id: string,
  firstName: string,
  title: string,
  subtitle: string | null,
  sportId: string | null,
  cheers: number,
): Item => ({
  id,
  kind: "achievement",
  at: "2026-12-09T20:40:00Z",
  sportId,
  person: { userId: "7a9c1e3f-5b7d-4f9a-b1c3-d5e7f9a1b3c5", firstName, initial: firstName[0], isMe: false },
  badge: {
    id: "full_squad",
    title: "Full squad",
    iconPath: "M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6zM8.5 12l2.5 2.5 4.5-5",
  },
  title,
  subtitle,
  cheers,
  cheeredByMe: false,
});

/** The prototype's achievements, and one from before the feed knew the sport. */
const ITEMS = () => [
  achievement(
    "3f1c9a2e-5b7d-4e8f-a1c3-5e7f9b1d3a5c",
    "Mara",
    "Mara earned Full squad",
    "Tennis doubles at Clujana",
    "tennis",
    12,
  ),
  achievement(
    "8b2d4f6a-1c3e-4a5b-9d7f-2e4a6c8b0d1f",
    "Vlad",
    "Vlad earned Organiser",
    "Football 6v6 at Făget Sport Arena",
    "football",
    8,
  ),
  achievement("5d7f9b1d-3a5c-4e8f-b1c3-6a8c0e2f4b6d", "Ioana", "Ioana earned First game", null, null, 0),
];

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
  game("1f3a5b7c-9d1e-4f2a-b4c6-8e0f2a4b6c8d", "Tennis doubles", "tennis", "2026-12-11T17:00:00Z"),
  game("9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c", "Football 6v6", "football", "2026-12-12T18:00:00Z"),
];

type Server = {
  mainSport: string;
  items: Item[];
  games: typeof GAMES;
  /** How many achievements a page holds. */
  pageSize: number;
  failFeed: boolean;
  failGames: boolean;
  failCheer: boolean;
  sportsAsked: string[];
  cheerCalls: string[];
};

/** Signs in, fixes the time at 15:00 in Cluj on Thursday 10 December, and answers /me and the feed. */
async function setUp(page: Page, changes: Partial<Server> = {}) {
  const server: Server = {
    mainSport: "all",
    items: ITEMS(),
    games: GAMES,
    pageSize: 20,
    failFeed: false,
    failGames: false,
    failCheer: false,
    sportsAsked: [],
    cheerCalls: [],
    ...changes,
  };
  const error = {
    status: 500,
    contentType: "application/problem+json",
    json: { status: 500, title: "Error" },
  };
  await page.clock.setFixedTime(new Date("2026-12-10T13:00:00Z"));
  await page.route("**/api/v1/me", async (route: Route) => {
    const request = route.request();
    if (request.method() === "PATCH") {
      server.mainSport = (request.postDataJSON() as { mainSport: string }).mainSport;
    }
    if (request.method() === "GET" || request.method() === "PATCH") {
      return route.fulfill({ json: { ...ME, mainSport: server.mainSport } });
    }
    return route.fallback();
  });
  await page.route(
    (url) => url.pathname === "/api/v1/chats",
    (route) => route.fulfill({ json: { items: [], nextCursor: null, unreadCount: 0 } }),
  );
  await page.route("**/api/v1/open-games?*", (route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route(
    (url) => url.pathname === "/api/v1/feed",
    async (route: Route) => {
      if (server.failFeed) return route.fulfill(error);
      const query = new URL(route.request().url()).searchParams;
      const sportId = query.get("sportId") ?? "all";
      server.sportsAsked.push(sportId);
      const listed = server.items.filter((i) => sportId === "all" || !i.sportId || i.sportId === sportId);
      const from = Number(query.get("cursor") ?? 0);
      const next = from + server.pageSize;
      await route.fulfill({
        json: { items: listed.slice(from, next), nextCursor: next < listed.length ? String(next) : null },
      });
    },
  );
  await page.route(
    (url) => url.pathname === "/api/v1/feed/games",
    (route: Route) =>
      server.failGames
        ? route.fulfill(error)
        : route.fulfill({ json: { items: server.games, nextCursor: null } }),
  );
  await page.route("**/api/v1/feed/*/cheer", async (route: Route) => {
    const method = route.request().method();
    const id = new URL(route.request().url()).pathname.split("/").at(-2)!;
    server.cheerCalls.push(`${method} ${id}`);
    if (server.failCheer) return route.fulfill(error);
    const item = server.items.find((one) => one.id === id);
    if (!item) return route.fulfill({ status: 404, json: { status: 404, title: "Not found" } });
    const on = method === "PUT";
    if (item.cheeredByMe !== on) {
      item.cheeredByMe = on;
      item.cheers += on ? 1 : -1;
    }
    await route.fulfill({ json: item });
  });
  return server;
}

const section = (page: Page) => page.getByRole("region", { name: "What's happening" });
const achievements = (page: Page) => section(page).getByRole("list", { name: "Achievements" });
const matching = (page: Page) => section(page).getByRole("list", { name: "Open games that match you" });
const card = (page: Page, title: string) =>
  achievements(page).getByRole("listitem").filter({ hasText: title });
const cheer = (page: Page, title: string) => card(page, title).getByRole("button", { name: /^Cheer \d+$/ });
const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });
const sportButton = (page: Page) => page.getByRole("button", { name: /^Your main sport:/ });

async function expectCheered(button: Locator, count: number, on: boolean) {
  await expect(button).toHaveText(`Cheer ${count}`);
  await expect(button).toHaveAttribute("aria-pressed", String(on));
}

async function openHome(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /^(Your main sport|Sportul tău principal):/ })).toBeVisible();
}

test.describe("What's happening on Home", () => {
  test("shows the games that match you and the achievements, after the open games", async ({ page }) => {
    await setUp(page);
    await openHome(page);

    await expect(section(page).getByRole("heading", { level: 2, name: "What's happening" })).toBeVisible();
    await expect(matching(page).getByRole("listitem")).toHaveCount(2);
    await expect(
      matching(page).getByRole("button", {
        name: /^Tennis doubles at Terenuri tenis Clujana, Friday 11 December, 19:00/,
      }),
    ).toBeVisible();
    await expect(achievements(page).getByRole("listitem")).toHaveText([
      /Mara earned Full squad.*Tennis doubles at Clujana.*Cheer 12/,
      /Vlad earned Organiser.*Football 6v6 at Făget Sport Arena.*Cheer 8/,
      /Ioana earned First game.*Cheer 0/,
    ]);
    await expectCheered(cheer(page, "Mara earned Full squad"), 12, false);
    // Each Cheer button says which achievement it is for.
    await expect(cheer(page, "Mara earned Full squad")).toHaveAccessibleDescription("Mara earned Full squad");

    // The last section of Home, as in the prototype.
    const order = await page
      .getByRole("heading", { level: 2 })
      .evaluateAll((headings) => headings.map((heading) => heading.textContent));
    expect(order.slice(-2)).toEqual(["Open games near you", "What's happening"]);

    await cheer(page, "Ioana earned First game").scrollIntoViewIfNeeded();
    await expectLayoutOk(page);
    const results = await new AxeBuilder({ page }).exclude('nav[aria-label="Main"]').analyze();
    expect(results.violations).toEqual([]);
  });

  test("a matching game opens its game sheet", async ({ page }) => {
    await setUp(page);
    await openHome(page);
    await matching(page)
      .getByRole("button", { name: /^Football 6v6/ })
      .click();
    await expect(page.locator("dialog[open]")).toHaveAttribute("data-sheet", "game");
  });

  test("cheering counts at once, turns the button Abyss with green text, and stays after a reload", async ({
    page,
  }) => {
    const server = await setUp(page);
    await openHome(page);
    const button = cheer(page, "Mara earned Full squad");
    await expect(button.locator("span")).toHaveCSS("background-color", "rgb(220, 247, 216)");

    await button.click();
    await expectCheered(button, 13, true);
    await expect(button.locator("span")).toHaveCSS("background-color", "rgb(15, 46, 42)");
    await expect(button.locator("span")).toHaveCSS("color", "rgb(17, 213, 19)");
    await expect.poll(() => server.cheerCalls).toEqual(["PUT 3f1c9a2e-5b7d-4e8f-a1c3-5e7f9b1d3a5c"]);
    await expectCheered(cheer(page, "Vlad earned Organiser"), 8, false);

    await page.reload();
    await expectCheered(cheer(page, "Mara earned Full squad"), 13, true);

    // A second tap takes the cheer back.
    await cheer(page, "Mara earned Full squad").click();
    await expectCheered(cheer(page, "Mara earned Full squad"), 12, false);
    await expect.poll(() => server.cheerCalls.at(-1)).toBe("DELETE 3f1c9a2e-5b7d-4e8f-a1c3-5e7f9b1d3a5c");
    await page.reload();
    await expectCheered(cheer(page, "Mara earned Full squad"), 12, false);
  });

  test("cheering works with the keyboard", async ({ page }) => {
    const server = await setUp(page);
    await openHome(page);
    await cheer(page, "Vlad earned Organiser").focus();
    await page.keyboard.press("Enter");
    await expectCheered(cheer(page, "Vlad earned Organiser"), 9, true);
    // Pressed again straight away, while the first may still be on its way: it waits its turn.
    await page.keyboard.press("Space");
    await expectCheered(cheer(page, "Vlad earned Organiser"), 8, false);
    await expect.poll(() => server.cheerCalls.map((call) => call.split(" ")[0])).toEqual(["PUT", "DELETE"]);
  });

  test("puts the count back and says so when a cheer cannot be saved", async ({ page }) => {
    await setUp(page, { failCheer: true });
    await openHome(page);
    await cheer(page, "Mara earned Full squad").click();
    await expect(toast(page, "Your cheer could not be saved.")).toBeVisible();
    await expectCheered(cheer(page, "Mara earned Full squad"), 12, false);
  });

  test("follows the main sport, and keeps what has no sport", async ({ page }) => {
    const server = await setUp(page);
    await openHome(page);
    await expect(achievements(page).getByRole("listitem")).toHaveCount(3);

    await sportButton(page).click();
    await page.getByRole("menu").getByRole("menuitemradio", { name: "Tennis" }).click();
    await expect(achievements(page).getByRole("listitem")).toHaveText([
      /Mara earned Full squad/,
      /Ioana earned First game/,
    ]);
    await expect(matching(page).getByRole("listitem")).toHaveCount(1);
    await expect(matching(page)).not.toContainText("Football 6v6");
    expect(server.sportsAsked).toEqual(["all", "tennis"]);

    // A sport with neither games nor its own achievements: the row goes, what has no sport stays.
    await sportButton(page).click();
    await page.getByRole("menu").getByRole("menuitemradio", { name: "Padel" }).click();
    await expect(achievements(page).getByRole("listitem")).toHaveText([/Ioana earned First game/]);
    await expect(matching(page)).toHaveCount(0);
  });

  test("Show more brings the older achievements", async ({ page }) => {
    await setUp(page, { pageSize: 2 });
    await openHome(page);
    await expect(achievements(page).getByRole("listitem")).toHaveCount(2);
    const more = section(page).getByRole("button", { name: "Show more" });
    await more.scrollIntoViewIfNeeded();
    await expectLayoutOk(page);

    await more.click();
    await expect(achievements(page).getByRole("listitem")).toHaveCount(3);
    await expect(card(page, "Ioana earned First game")).toBeVisible();
    await expect(more).toHaveCount(0);
  });

  test("is left out when there is nothing to show", async ({ page }) => {
    await setUp(page, { items: [], games: [] });
    await openHome(page);
    await expect(page.getByText("No open games this week.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "What's happening" })).toHaveCount(0);
  });

  test("shows the achievements without the row when the matching games cannot be loaded", async ({
    page,
  }) => {
    await setUp(page, { failGames: true });
    await openHome(page);
    await expect(achievements(page).getByRole("listitem")).toHaveCount(3);
    await expect(matching(page)).toHaveCount(0);
  });

  test("says so when the achievements cannot be loaded", async ({ page }) => {
    await setUp(page, { failFeed: true });
    await openHome(page);
    await expect(section(page).getByText("What's happening could not be loaded.")).toBeVisible();
    await expect(matching(page).getByRole("listitem")).toHaveCount(2);
    await expect(achievements(page)).toHaveCount(0);
  });

  test.describe("in a Romanian browser", () => {
    test.use({ locale: "ro-RO" });

    test("is in Romanian", async ({ page }) => {
      await setUp(page);
      await openHome(page);
      const ro = page.getByRole("region", { name: "Ce se întâmplă" });
      await expect(ro.getByRole("heading", { level: 2, name: "Ce se întâmplă" })).toBeVisible();
      await expect(ro.getByRole("list", { name: "Meciuri deschise care ți se potrivesc" })).toBeVisible();
      const button = ro.getByRole("list", { name: "Realizări" }).getByRole("button").first();
      await expect(button).toHaveText("Bravo 12");
      await button.click();
      await expect(button).toHaveText("Bravo 13");
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await button.scrollIntoViewIfNeeded();
      await expectLayoutOk(page);
    });
  });
});
