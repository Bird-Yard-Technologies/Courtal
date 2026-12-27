import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * The Games tab (COURTAL-71). Prism always answers with its examples, so the tests answer /me, the open games,
 * your games and their levels themselves. The time is fixed at Thursday 10 December 2026, 15:00 in Cluj, so
 * the week runs from Thursday 10 to Wednesday 16. Until sign-in exists on the website (COURTAL-54 and 55),
 * the tests set the session cookie.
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

const CLUJANA = { id: "clujana", name: "Terenuri tenis Clujana" };
const FAGET = { id: "faget", name: "Făget Sport Arena" };

const game = (
  id: string,
  title: string,
  sportId: string,
  startsAt: string,
  filled: number,
  total: number,
  myStatus: string | null = null,
) => ({
  id,
  title,
  sportId,
  formatId: "x",
  venue: sportId === "tennis" ? CLUJANA : FAGET,
  startsAt,
  lengthMinutes: 90,
  levelId: "int",
  filled,
  total,
  publicPositions: [{ positionId: null, open: 1 }],
  organiserFirstName: "Mara",
  myStatus,
});

/** Out of order on purpose: the tab sorts them. */
const OPEN = [
  game(
    "9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c",
    "Football 5v5",
    "football",
    "2026-12-13T16:00:00Z",
    7,
    10,
    "accepted",
  ),
  game("1f3a5b7c-9d1e-4f2a-b4c6-8e0f2a4b6c8d", "Tennis doubles", "tennis", "2026-12-11T17:00:00Z", 3, 4),
  game(
    "2b4d6f8a-0c1e-4a3b-9d5f-7e9a1c3b5d7f",
    "Tennis singles",
    "tennis",
    "2026-12-12T08:00:00Z",
    1,
    2,
    "requested",
  ),
  game("4c6e8a0b-2d3f-4b5c-8e7f-9a1b3c5d7e9f", "Volleyball 6v6", "volleyball", "2026-12-14T17:30:00Z", 8, 12),
];

const MINE_ID = "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a";
const LATER_ID = "7e9a1c3b-5d7f-4b2c-8e0a-2c4e6a8b0d1f";
const PAST_ID = "8f0b2d4c-6e8a-4c3d-9f1b-3d5f7b9c1e2a";

const untimed = (id: string, title: string, sportId: string) => ({
  id,
  title,
  sportId,
  venue: { id: null, name: "" },
  startsAt: null,
  status: "scheduled",
  myStatus: "organiser",
  organiserFirstName: "Iarina",
  filled: 2,
  total: 12,
  waitingRequests: 1,
});
const MINE = [
  {
    id: MINE_ID,
    title: "Football 6v6",
    sportId: "football",
    venue: FAGET,
    startsAt: "2026-12-12T17:00:00Z",
    status: "scheduled",
    myStatus: "organiser",
    organiserFirstName: "Iarina",
    filled: 3,
    total: 12,
    waitingRequests: 2,
  },
  // Next week's game stays off this week's tab.
  { ...game("5d7f9b1c-3e4a-4c6d-9f8a-0b2c4d6e8f0a", "Padel doubles", "padel", "2026-12-19T09:00:00Z", 2, 4) },
  // "Find one later": no time yet. It shows in the list under "Organised by you".
  { ...untimed(LATER_ID, "Volleyball 6v6", "volleyball"), waitingRequests: 0 },
  // "Find one later" whose days have all passed: it stays off.
  untimed(PAST_ID, "Tennis singles", "tennis"),
];

/** What GET /games/{gameId} adds: the level, and the days a game without a time could be on. */
const DETAILS: Record<string, { levelId: string; candidateDays: string[] }> = {
  [MINE_ID]: { levelId: "adv", candidateDays: [] },
  [LATER_ID]: { levelId: "beg", candidateDays: ["2026-12-15", "2026-12-13"] },
  [PAST_ID]: { levelId: "int", candidateDays: ["2026-12-08", "2026-12-09"] },
};

type Server = { openQueries: URLSearchParams[]; open: typeof OPEN };

async function setUp(
  page: Page,
  baseURL: string | undefined,
  changes: { mainSport?: string; open?: typeof OPEN } = {},
) {
  const server: Server = { openQueries: [], open: changes.open ?? OPEN };
  await page.context().addCookies([{ name: "courtal_session", value: "e2e", url: baseURL! }]);
  await page.clock.setFixedTime(new Date("2026-12-10T13:00:00Z"));
  await page.route("**/api/v1/me", (route: Route) =>
    route.fulfill({ json: { ...ME, mainSport: changes.mainSport ?? "all" } }),
  );
  await page.route("**/api/v1/open-games?*", async (route: Route) => {
    server.openQueries.push(new URL(route.request().url()).searchParams);
    await route.fulfill({ json: { items: server.open, nextCursor: null } });
  });
  await page.route("**/api/v1/me/games?*", (route: Route) =>
    route.fulfill({
      json: {
        items: MINE.map((g) => ({ waitingRequests: 2, ...g, status: "scheduled", myStatus: "organiser" })),
        nextCursor: null,
      },
    }),
  );
  await page.route(/\/api\/v1\/games\/[0-9a-f-]+$/, (route: Route) => {
    const id = new URL(route.request().url()).pathname.split("/").pop()!;
    return route.fulfill({ json: { id, ...(DETAILS[id] ?? { levelId: "int", candidateDays: [] }) } });
  });
  return server;
}

const view = (page: Page, name: string) =>
  page.getByRole("radiogroup", { name: "View" }).getByRole("radio", { name, exact: true });
const chip = (page: Page, name: string) =>
  page.getByRole("group", { name: "Sport" }).getByRole("button", { name, exact: true });
const days = (page: Page) => page.getByRole("group", { name: "Day" }).getByRole("button");
const day = (page: Page, name: RegExp) =>
  page.getByRole("group", { name: "Day" }).getByRole("button", { name });
const cards = (page: Page) => page.locator("main ul > li");

async function openGames(page: Page, path = "/games") {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // The open games have arrived once the week shows its dots, or the list its cards.
  await expect(page.locator("main [class*=dotOpen], main li").first()).toBeAttached();
}

test.describe("Games tab", () => {
  test("shows this week as a calendar from today, as in the screenshot", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openGames(page);

    await expect(page.getByRole("heading", { level: 1, name: "Open games" })).toBeVisible();
    await expect(page.getByText("Near you this week")).toBeVisible();
    await expect(view(page, "Calendar")).toBeChecked();
    await expect(chip(page, "All")).toHaveAttribute("aria-pressed", "true");

    await expect(days(page)).toHaveCount(7);
    await expect(days(page).first()).toHaveAccessibleName("Thursday 10 December, no games");
    await expect(days(page).last()).toHaveAccessibleName("Wednesday 16 December, no games");
    await expect(days(page).first()).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("heading", { level: 2, name: "Today" })).toBeVisible();
    await expect(page.getByText("No open games this day.")).toBeVisible();

    await day(page, /^Friday 11 December/).click();
    await expect(page.getByRole("heading", { level: 2, name: "Tomorrow, Fri 11 Dec" })).toBeVisible();
    await expect(page.getByText("1 game", { exact: true })).toBeVisible();
    await expect(cards(page)).toHaveCount(1);
    await expect(
      cards(page).getByRole("button", {
        name: /^Tennis doubles at Terenuri tenis Clujana, Friday 11 December, 19:00/,
      }),
    ).toBeVisible();
    await expect(cards(page)).toContainText("Join");

    // Only this week, every sport, computed from today in Cluj.
    const asked = server.openQueries[0];
    expect(asked.get("from")).toBe("2026-12-10");
    expect(asked.get("to")).toBe("2026-12-16");
    expect(asked.get("sportId")).toBe("all");

    await expectLayoutOk(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test("puts your own game first on its day, with its requests", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openGames(page);
    await expect(day(page, /^Saturday 12 December/)).toHaveAccessibleName("Saturday 12 December, 2 games");
    await day(page, /^Saturday 12 December/).click();

    await expect(page.getByRole("heading", { level: 2, name: "Saturday 12 December" })).toBeVisible();
    await expect(page.getByText("2 games", { exact: true })).toBeVisible();
    await expect(cards(page)).toHaveCount(2);
    await expect(cards(page).nth(0)).toContainText("Football 6v6");
    await expect(cards(page).nth(0)).toContainText("2 requests");
    await expect(cards(page).nth(0)).toContainText("Advanced");
    await expect(cards(page).nth(1)).toContainText("Tennis singles");
    await expect(cards(page).nth(1)).toContainText("Pending");
    await expectLayoutOk(page);

    // Your own game opens the organiser sheet (organiser.spec.ts).
    await cards(page).nth(0).getByRole("button").click();
    await expect(page).toHaveURL(/[?&]sheet=game(:|%3A)[0-9a-f-]{36}/);
    await expect(page.locator('dialog[data-sheet="game"]')).toHaveAttribute("data-state", "open");
  });

  test("filters by sport and keeps the sport, day and view through a reload", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openGames(page);

    await chip(page, "Football").click();
    await expect(chip(page, "Football")).toHaveAttribute("aria-pressed", "true");
    await expect(day(page, /^Friday 11 December/)).toHaveAccessibleName("Friday 11 December, no games");
    await day(page, /^Sunday 13 December/).click();
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText("Football 5v5");
    await expect(cards(page)).toContainText("You're in");
    await expect(page).toHaveURL(/sport=football/);
    await expect(page).toHaveURL(/day=2026-12-13/);

    await page.reload();
    await expect(chip(page, "Football")).toHaveAttribute("aria-pressed", "true");
    await expect(day(page, /^Sunday 13 December/)).toHaveAttribute("aria-pressed", "true");
    await expect(cards(page)).toHaveCount(1);

    await view(page, "List").click();
    await expect(page).toHaveURL(/view=list/);
    await page.reload();
    await expect(view(page, "List")).toBeChecked();
    await expect(chip(page, "Football")).toHaveAttribute("aria-pressed", "true");
  });

  test("lists your games and this week's open games in time order", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openGames(page, "/games?view=list");

    const organised = page.getByRole("region", { name: "Organised by you" });
    await expect(organised.getByRole("listitem")).toHaveCount(2);
    await expect(organised.getByRole("listitem").nth(0)).toContainText("Football 6v6");
    await expect(organised.getByRole("listitem").nth(0)).toContainText("2 requests");
    // Without a time, as in the prototype: "Week" over the first day it could be on, and no court yet.
    const later = organised.getByRole("listitem").nth(1);
    await expect(later.getByRole("button")).toHaveAccessibleName(
      /^Volleyball 6v6, no court yet, players pick a time, 2 of 12 ?, Beginner$/,
    );
    await expect(later).toContainText("Week13");
    await expect(later).toContainText("No court yet");

    const needed = page.getByRole("region", { name: "Players needed" });
    await expect(needed.getByRole("listitem")).toHaveCount(4);
    for (const [i, title] of [
      "Tennis doubles",
      "Tennis singles",
      "Football 5v5",
      "Volleyball 6v6",
    ].entries()) {
      await expect(needed.getByRole("listitem").nth(i)).toContainText(title);
    }
    await expectLayoutOk(page);

    await chip(page, "Tennis").click();
    await expect(needed.getByRole("listitem")).toHaveCount(2);
    // Your own games follow the filter too, and the past "Find one later" tennis game stays off.
    await expect(organised).toHaveCount(0);
    await chip(page, "Volleyball").click();
    await expect(organised.getByRole("listitem")).toHaveCount(1);
    await expect(organised).toContainText("Volleyball 6v6");
    await chip(page, "Basketball").click();
    await expect(needed.getByText("No open games this week.")).toBeVisible();
    await expect(needed.getByRole("list")).toHaveCount(0);
  });

  test("lists the games you joined, open or private, once (COURTAL-316)", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    const mine = (id: string, title: string, startsAt: string | null, myStatus: string) => ({
      ...untimed(id, title, "tennis"),
      venue: startsAt ? CLUJANA : { id: null, name: "" },
      startsAt,
      myStatus,
      organiserFirstName: "Mara",
      waitingRequests: 0,
    });
    await page.route("**/api/v1/me/games?role=joined*", (route: Route) =>
      route.fulfill({
        json: {
          items: [
            // Open to everyone, so it is among the open games too.
            mine(
              "2b4d6f8a-0c1e-4a3b-9d5f-7e9a1c3b5d7f",
              "Tennis singles",
              "2026-12-12T08:00:00Z",
              "requested",
            ),
            mine(
              "a1b2c3d4-0c1e-4a3b-9d5f-000000000001",
              "Private doubles",
              "2026-12-11T16:00:00Z",
              "accepted",
            ),
            mine("a1b2c3d4-0c1e-4a3b-9d5f-000000000002", "Some day", null, "accepted"),
            mine(
              "a1b2c3d4-0c1e-4a3b-9d5f-000000000003",
              "Not this week",
              "2026-12-11T18:00:00Z",
              "declined_week",
            ),
          ],
          nextCursor: null,
        },
      }),
    );
    await openGames(page, "/games?view=list");
    const joined = page.getByRole("region", { name: "Games you joined" }).getByRole("listitem");
    await expect(joined).toHaveCount(3);
    await expect(joined.nth(0)).toContainText("Private doubles");
    await expect(joined.nth(0)).toContainText("You're in");
    await expect(joined.nth(1)).toContainText("Tennis singles");
    await expect(joined.nth(1)).toContainText("Pending");
    await expect(joined.nth(2)).toContainText("No court yet");
    await expect(page.getByRole("region", { name: "Players needed" })).not.toContainText("Tennis singles");
    await expectLayoutOk(page);

    await view(page, "Calendar").click();
    await day(page, /11 December/).click();
    await expect(cards(page).filter({ hasText: "Private doubles" })).toHaveCount(1);
    await cards(page).filter({ hasText: "Private doubles" }).getByRole("button").click();
    await expect(page.locator('dialog[data-sheet="game"]')).toHaveAttribute("data-state", "open");
  });

  test("hides your own game when another sport is chosen", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openGames(page, "/games?sport=tennis&day=2026-12-12");
    await expect(day(page, /^Saturday 12 December/)).toHaveAccessibleName("Saturday 12 December, 1 game");
    await expect(page.locator("main [class*=dotMine]")).toHaveCount(0);
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText("Tennis singles");

    await chip(page, "Football").click();
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText("Football 6v6");
    await expect(page.locator("main [class*=dotMine]")).toHaveCount(1);
  });

  test("starts the filter on your main sport", async ({ page, baseURL }) => {
    await setUp(page, baseURL, { mainSport: "tennis" });
    await openGames(page);
    await expect(chip(page, "Tennis")).toHaveAttribute("aria-pressed", "true");
    await expect(day(page, /^Sunday 13 December/)).toHaveAccessibleName("Sunday 13 December, no games");
  });

  test("goes back to today when the day in the address has passed", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openGames(page, "/games?day=2026-12-02");
    await expect(days(page).first()).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("heading", { level: 2, name: "Today" })).toBeVisible();
  });

  test("works with the keyboard", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openGames(page);

    await view(page, "Calendar").focus();
    await page.keyboard.press("ArrowLeft");
    await expect(view(page, "List")).toBeChecked();
    await expect(page.getByRole("region", { name: "Players needed" })).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(view(page, "Calendar")).toBeChecked();

    await day(page, /^Friday 11 December/).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 2, name: "Tomorrow, Fri 11 Dec" })).toBeVisible();

    await chip(page, "Tennis").focus();
    await page.keyboard.press("Enter");
    await expect(chip(page, "Tennis")).toHaveAttribute("aria-pressed", "true");
  });

  test.describe("in a Romanian browser", () => {
    test.use({ locale: "ro-RO" });

    test("shows the week and the titles in Romanian", async ({ page, baseURL }) => {
      await setUp(page, baseURL);
      await openGames(page, "/games?day=2026-12-12");
      await expect(page.getByRole("heading", { level: 1, name: "Meciuri deschise" })).toBeVisible();
      await expect(page.getByText("Lângă tine săptămâna asta")).toBeVisible();
      await expect(page.getByRole("heading", { level: 2, name: "Sâmbătă 12 decembrie" })).toBeVisible();
      await expect(page.getByText("2 meciuri", { exact: true })).toBeVisible();
      await expect(cards(page).nth(0)).toContainText("2 cereri");

      await page.getByRole("group", { name: "Ziua" }).getByRole("button").nth(1).click();
      await expect(page.getByRole("heading", { level: 2, name: "Mâine, Vin 11 dec" })).toBeVisible();
      await expectLayoutOk(page);
    });
  });
});
