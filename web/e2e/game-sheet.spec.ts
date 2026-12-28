import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import { png } from "./photo-fixtures";
import { fakePush, pushSeen, setUpNotifications, SUBSCRIPTION, type FakePush } from "./push-fixtures";

/*
 * The game sheet and the join flow (COURTAL-72). The tests play the backend with page.route: they answer the
 * game sheet, the join request, Cancel and Leave, and the player profiles, and keep your place in the game
 * so that "the organiser accepts" is the test changing it. The time is fixed at Thursday 10 December 2026,
 * 15:00 in Cluj. Until sign-in exists on the website (COURTAL-54 and 55), the tests set the session cookie.
 */

/** The tests' time: Thursday 10 December 2026, 15:00 in Cluj. */
const NOW = new Date("2026-12-10T13:00:00Z");
/** How often an open sheet asks again while you wait (POLL_MS in use-game-detail.ts). */
const POLL_MS = 5_000;

const ME_ID = "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63";
const ME = {
  id: ME_ID,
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

const GAME_ID = "9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c";
const MINE_ID = "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a";
const FAGET = { id: "faget", name: "Făget Sport Arena" };
const VLAD_ID = "7d8e9f0a-1b2c-4d3e-8f4a-5b6c7d8e9f0a";
const CRISTI_ID = "5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4";
const ANA_ID = "6c1d2e3f-4a5b-4c6d-9e7f-8091a2b3c4d5";

type Status = null | "requested" | "accepted";

/** The players' levels in football from its survey. The others have none, whatever they set before (D24). */
const LEVELS: Record<string, number> = { Vlad: 3.9, Cristi: 5.4 };

const summary = (
  userId: string | null,
  firstName: string,
  levelId: string | null,
  gamesPlayed: number,
  positionId: string,
  extra: { organiser?: boolean; guest?: boolean } = {},
) => ({
  membershipId: null,
  userId,
  firstName,
  initial: firstName.charAt(0),
  level: LEVELS[firstName] ?? null,
  levelId,
  gamesPlayed,
  positionId,
  organiser: extra.organiser ?? false,
  guest: extra.guest ?? false,
});

const VLAD = summary(VLAD_ID, "Vlad", "int", 27, "mid", { organiser: true });

/** Screenshot 15-gamedetail, a week later: Vlad's Football 6v6 on Thursday 17 December at 20:30, 3 of 12 open. */
function detail(status: Status) {
  const players = [
    VLAD,
    summary(CRISTI_ID, "Cristi", "adv", 40, "def"),
    // Ana has not set a level yet (decision D3).
    summary(ANA_ID, "Ana", null, 1, "def"),
    summary(null, "Bogdan", null, 0, "mid", { guest: true }),
    ...["Dan", "Paul", "Tudor", "Mihai"].map((name, i) =>
      summary(`0000000${i}-1111-4111-8111-111111111111`, name, "int", 10 + i, "mid"),
    ),
  ];
  if (status === "accepted") players.push(summary(ME_ID, "Iarina", "int", 12, "gk"));
  return {
    id: GAME_ID,
    code: "7KQ2WD",
    status: "scheduled",
    title: "Football 6v6",
    sportId: "football",
    formatId: "6v6",
    positionsEnabled: true,
    levelId: "int",
    venue: FAGET,
    court: "have",
    startsAt: "2026-12-17T18:30:00Z",
    endsAt: "2026-12-17T20:00:00Z",
    lengthMinutes: 90,
    spotsOpen: status === "accepted" ? 3 : 4,
    openPositions:
      status === "accepted"
        ? [
            { positionId: "gk", open: 0 },
            { positionId: "def", open: 1 },
            { positionId: "mid", open: 0 },
            { positionId: "fwd", open: 2 },
          ]
        : [
            { positionId: "gk", open: 1 },
            { positionId: "def", open: 1 },
            { positionId: "fwd", open: 2 },
          ],
    organiser: VLAD,
    players,
    myStatus: status,
  };
}

const openGame = (status: Status) => ({
  id: GAME_ID,
  title: "Football 6v6",
  sportId: "football",
  formatId: "6v6",
  venue: FAGET,
  startsAt: "2026-12-17T18:30:00Z",
  lengthMinutes: 90,
  levelId: "int",
  filled: 8,
  total: 12,
  publicPositions: [
    { positionId: "gk", open: 1 },
    { positionId: "def", open: 1 },
    { positionId: "fwd", open: 2 },
  ],
  organiserFirstName: "Vlad",
  myStatus: status,
});

const PROFILES: Record<string, object> = {
  [CRISTI_ID]: {
    firstName: "Cristi",
    initial: "C",
    level: 5.4,
    levelId: "adv",
    gamesPlayed: 40,
    preferredPositionId: "def",
  },
  [ANA_ID]: {
    firstName: "Ana",
    initial: "A",
    level: null,
    levelId: null,
    gamesPlayed: 1,
    preferredPositionId: null,
  },
  [VLAD_ID]: {
    firstName: "Vlad",
    initial: "V",
    level: 3.9,
    levelId: "int",
    gamesPlayed: 27,
    preferredPositionId: "mid",
  },
};

type Server = {
  status: Status;
  asked: unknown[];
  spotDeleted: number;
  profilesAsked: string[];
  /** Your payment request for the game (COURTAL-94); none answers 404, as the API. */
  payment: object | null;
};

/** `prefers` is the position you set for football in Profile (COURTAL-195). */
async function setUp(page: Page, baseURL: string | undefined, status: Status = null, prefers?: string) {
  const server: Server = { status, asked: [], spotDeleted: 0, profilesAsked: [], payment: null };
  await page.context().addCookies([{ name: "courtal_session", value: "e2e", url: baseURL! }]);
  await page.clock.setFixedTime(NOW);
  await page.route("**/api/v1/me", (route: Route) =>
    route.fulfill({
      json: {
        ...ME,
        sports: prefers ? [{ sportId: "football", levelId: null, preferredPositionId: prefers }] : [],
      },
    }),
  );
  await page.route("**/api/v1/auth/csrf", (route: Route) => route.fulfill({ status: 204 }));
  // The list keeps what it said when the page loaded, as a real list would until it is loaded again.
  const listed = status;
  await page.route("**/api/v1/open-games?*", (route: Route) =>
    route.fulfill({ json: { items: [openGame(listed)], nextCursor: null } }),
  );
  await page.route("**/api/v1/me/games?*", (route: Route) => {
    const role = new URL(route.request().url()).searchParams.get("role");
    const items =
      role === "organised"
        ? [
            {
              id: MINE_ID,
              title: "Tennis singles",
              sportId: "tennis",
              venue: { id: "clujana", name: "Terenuri tenis Clujana" },
              startsAt: "2026-12-10T16:00:00Z",
              status: "scheduled",
              myStatus: "organiser",
              organiserFirstName: "Iarina",
              filled: 1,
              total: 2,
              waitingRequests: 1,
            },
          ]
        : [];
    return route.fulfill({ json: { items, nextCursor: null } });
  });
  await page.route(`**/api/v1/games/${MINE_ID}`, (route: Route) =>
    route.fulfill({ json: { id: MINE_ID, levelId: "int", candidateDays: [] } }),
  );
  await page.route("**/api/v1/games/*/detail", (route: Route) =>
    route.fulfill({ json: detail(server.status) }),
  );
  await page.route("**/api/v1/games/*/join-requests", (route: Route) => {
    const body = route.request().postDataJSON() as { positionId: string | null };
    server.asked.push(body);
    server.status = "requested";
    return route.fulfill({ json: { gameId: GAME_ID, status: "requested", positionId: body.positionId } });
  });
  await page.route("**/api/v1/games/*/my-spot", (route: Route) => {
    server.spotDeleted += 1;
    server.status = null;
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/v1/games/*/my-payment", (route: Route) =>
    server.payment ? route.fulfill({ json: server.payment }) : route.fulfill({ status: 204 }),
  );
  await page.route("**/api/v1/players/*?*", (route: Route) => {
    const url = new URL(route.request().url());
    const userId = url.pathname.split("/").pop() ?? "";
    server.profilesAsked.push(`${userId}:${url.searchParams.get("sportId")}`);
    const profile = PROFILES[userId];
    if (!profile) return route.fulfill({ status: 404, json: { status: 404, title: "Not found" } });
    return route.fulfill({ json: { userId, sportId: "football", ...profile } });
  });
  return server;
}

const sheet = (page: Page) => page.locator('dialog[data-sheet="game"]');
const playerSheet = (page: Page) => page.locator('dialog[data-sheet="player"]');
const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });
const card = (page: Page) => page.getByRole("button", { name: /^Football 6v6 at Făget Sport Arena/ });

/** Opens Home and taps the open game's card. */
async function openFromHome(page: Page) {
  await page.goto("/");
  await card(page).click();
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
  await expect(sheet(page).getByText("Organised by Vlad")).toBeVisible();
}

async function closeSheet(page: Page) {
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
}

test.describe("Game sheet", () => {
  test("says so when the game is not there for you any more, without Try again (COURTAL-402)", async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL);
    await page.route(`**/api/v1/games/${GAME_ID}/detail`, (route: Route) =>
      route.fulfill({ status: 404, contentType: "application/problem+json", body: "{}" }),
    );
    await page.goto(`/?sheet=game:${GAME_ID}`);
    await expect(sheet(page).getByText("You can no longer see this game.")).toBeVisible();
    await expect(sheet(page).getByRole("button", { name: "Try again" })).toHaveCount(0);
  });

  test("shows the game as in the screenshot, with the position picker first", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openFromHome(page);
    const s = sheet(page);

    await expect(page).toHaveURL(new RegExp(`[?&]sheet=game:${GAME_ID}`));
    await expect(s.getByText("Thu 17 Dec, 20:30")).toBeVisible();
    await expect(s.getByRole("heading", { name: "Football 6v6" })).toBeAttached();
    await expect(s.getByText("Făget Sport Arena", { exact: true })).toBeVisible();
    for (const [label, value] of [
      ["When", "Thursday 17 Dec, 20:30-22:00"],
      ["Format", "Football 6v6"],
      ["Level", "Intermediate"],
      ["Spots open", "4 of 12"],
    ]) {
      await expect(s.locator("dt", { hasText: label }).locator("+ dd")).toHaveText(value);
    }
    await expect(s.getByRole("link", { name: "Open in Google Maps" })).toHaveAttribute(
      "href",
      "https://www.google.com/maps/search/?api=1&query=F%C4%83get%20Sport%20Arena%2C%20Cluj-Napoca",
    );

    const picker = s.getByRole("group", { name: "Pick your position" });
    await expect(picker.getByRole("radio")).toHaveCount(3);
    await expect(picker.getByText("Goalkeeper")).toBeVisible();
    await expect(picker.getByText("2 open")).toBeVisible();
    await expect(s.getByRole("button", { name: "Pick a position first" })).toBeDisabled();

    // The picker comes before the players.
    const list = await s.getByRole("list", { name: "Players" }).elementHandle();
    // In one go: the sheet may still be sliding up.
    expect(
      await picker.evaluate(
        (el, other) => el.getBoundingClientRect().top < other!.getBoundingClientRect().top,
        list,
      ),
    ).toBe(true);

    const players = s.getByRole("list", { name: "Players" }).getByRole("listitem");
    await expect(players).toHaveCount(8);
    await expect(players.nth(0)).toContainText("Vlad, organiser");
    await expect(players.nth(0)).toContainText("Level 3.9, 27 games");
    await expect(players.nth(0)).toContainText("Midfielder");
    await expect(players.nth(1)).toContainText("Level 5.4, 40 games");
    // No level for the sport (decision D7).
    await expect(players.nth(2)).toContainText("Unleveled, 1 game");
    // What a player set before the surveys is not their level (decision D24).
    await expect(players.nth(4)).toContainText(/^.*Unleveled, 10 games/);
    // A friend added by name has no level or games.
    await expect(players.nth(3)).not.toContainText("Unleveled");
    // A friend added by name has no profile to open.
    await expect(players.nth(3).getByRole("button")).toHaveCount(0);

    await expectLayoutOk(page, { within: 'dialog[data-sheet="game"]' });
    const results = await new AxeBuilder({ page }).include('dialog[data-sheet="game"]').analyze();
    expect(results.violations).toEqual([]);
  });

  test("picks the position you prefer when it is open, and lets you pick another", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL, null, "gk");
    await openFromHome(page);
    const s = sheet(page);
    await expect(s.getByRole("radio", { name: /Goalkeeper/ })).toBeChecked();
    await expect(s.getByRole("button", { name: "Ask to join as goalkeeper" })).toBeEnabled();
    await s.getByRole("radio", { name: /Forward/ }).click();
    await s.getByRole("button", { name: "Ask to join as forward" }).click();
    await expect(s.getByText("Waiting for Vlad to accept you")).toBeVisible();
    expect(server.asked).toEqual([{ positionId: "fwd" }]);
  });

  test("says a game filled up while you wait to be accepted (COURTAL-384)", async ({ page, baseURL }) => {
    await setUp(page, baseURL, "requested");
    await page.route("**/api/v1/games/*/detail", (route: Route) =>
      route.fulfill({ json: { ...detail("requested"), spotsOpen: 0, openPositions: [] } }),
    );
    await openFromHome(page);
    await expect(
      sheet(page).getByText("The game is full. Vlad can accept you if a spot opens."),
    ).toBeVisible();
    await expect(sheet(page).getByRole("button", { name: "Cancel your request" })).toBeVisible();
    await expectLayoutOk(page, { within: 'dialog[data-sheet="game"]' });
  });

  test("picks nothing for you when the position you prefer is full", async ({ page, baseURL }) => {
    await setUp(page, baseURL, null, "mid");
    await openFromHome(page);
    const picker = sheet(page).getByRole("group", { name: "Pick your position" });
    await expect(picker.getByRole("radio")).toHaveCount(3);
    await expect(picker.getByRole("radio", { checked: true })).toHaveCount(0);
    await expect(sheet(page).getByRole("button", { name: "Pick a position first" })).toBeDisabled();
  });

  test("asks to join as the position picked, waits for the organiser, and cancels", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    await openFromHome(page);
    const s = sheet(page);

    await s.getByRole("radio", { name: /Goalkeeper/ }).click();
    await s.getByRole("button", { name: "Ask to join as goalkeeper" }).click();
    await expect(s.getByText("Waiting for Vlad to accept you")).toBeVisible();
    expect(server.asked).toEqual([{ positionId: "gk" }]);
    await expect(s.getByRole("group", { name: "Pick your position" })).toBeHidden();
    await expectLayoutOk(page, { within: 'dialog[data-sheet="game"]' });

    // The card says so at once.
    await closeSheet(page);
    await expect(card(page)).toContainText("Pending");

    await card(page).click();
    await s.getByRole("button", { name: "Cancel your request" }).click();
    await expect(toast(page, "Request cancelled")).toBeVisible();
    // Your pick stays, as in the prototype.
    await expect(s.getByRole("button", { name: "Ask to join as goalkeeper" })).toBeEnabled();
    await expect(s.getByRole("radio", { name: /Goalkeeper/ })).toBeChecked();
    expect(server.spotDeleted).toBe(1);
  });

  // The question about push, asked at a useful moment and never before (COURTAL-80).
  const pushAsk = (page: Page) => sheet(page).getByRole("group", { name: "Notifications" });

  test("asks whether to get told once you asked to join, and turns push on", async ({ page, baseURL }) => {
    await fakePush(page);
    await setUp(page, baseURL);
    const notifications = await setUpNotifications(page);
    await openFromHome(page);
    const s = sheet(page);
    await s.getByRole("radio", { name: /Goalkeeper/ }).click();
    // Not before you asked to join.
    await expect(pushAsk(page)).toHaveCount(0);

    await s.getByRole("button", { name: "Ask to join as goalkeeper" }).click();
    await expect(pushAsk(page).getByText("Get told when you are accepted?")).toBeVisible();
    // The browser's own question waits for the tap.
    expect((await pushSeen(page)).asked).toBe(0);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="game"]' });

    await pushAsk(page).getByRole("button", { name: "Turn on notifications" }).click();
    await expect(toast(page, "Notifications are on")).toBeVisible();
    await expect(pushAsk(page)).toHaveCount(0);
    expect((await pushSeen(page)).asked).toBe(1);
    expect(notifications.writes).toEqual([
      { method: "POST", path: "/api/v1/me/push-subscriptions", body: SUBSCRIPTION },
    ]);
    await expect(s.getByText("Waiting for Vlad to accept you")).toBeVisible();
  });

  test("does not ask again after Not now", async ({ page, baseURL }) => {
    await fakePush(page);
    await setUp(page, baseURL);
    const notifications = await setUpNotifications(page);
    await openFromHome(page);
    const s = sheet(page);
    await s.getByRole("radio", { name: /Goalkeeper/ }).click();
    await s.getByRole("button", { name: "Ask to join as goalkeeper" }).click();
    await pushAsk(page).getByRole("button", { name: "Not now" }).click();
    await expect(pushAsk(page)).toHaveCount(0);

    await s.getByRole("button", { name: "Cancel your request" }).click();
    await s.getByRole("button", { name: "Ask to join as goalkeeper" }).click();
    await expect(s.getByText("Waiting for Vlad to accept you")).toBeVisible();
    await expect(pushAsk(page)).toHaveCount(0);
    expect((await pushSeen(page)).asked).toBe(0);
    expect(notifications.writes).toEqual([]);
  });

  test("keeps the question when the browser's own question is closed without an answer", async ({
    page,
    baseURL,
  }) => {
    await fakePush(page, { answer: "default" });
    await setUp(page, baseURL);
    await setUpNotifications(page);
    await openFromHome(page);
    await sheet(page)
      .getByRole("radio", { name: /Goalkeeper/ })
      .click();
    await sheet(page).getByRole("button", { name: "Ask to join as goalkeeper" }).click();
    await pushAsk(page).getByRole("button", { name: "Turn on notifications" }).click();
    await expect.poll(async () => (await pushSeen(page)).asked).toBe(1);
    await expect(pushAsk(page).getByRole("button", { name: "Turn on notifications" })).toBeEnabled();
  });

  const NO_QUESTION: [string, FakePush][] = [
    ["push is already on", { permission: "granted", subscribed: true }],
    ["the browser blocks notifications", { permission: "denied" }],
    ["an iPhone has Courtal in a browser tab", { browser: "iphone" }],
  ];
  for (const [when, push] of NO_QUESTION) {
    test(`does not ask about push when ${when}`, async ({ page, baseURL }) => {
      await fakePush(page, push);
      await setUp(page, baseURL);
      await setUpNotifications(page);
      await openFromHome(page);
      await sheet(page)
        .getByRole("radio", { name: /Goalkeeper/ })
        .click();
      await sheet(page).getByRole("button", { name: "Ask to join as goalkeeper" }).click();
      await expect(sheet(page).getByText("Waiting for Vlad to accept you")).toBeVisible();
      await page.waitForTimeout(300);
      await expect(pushAsk(page)).toHaveCount(0);
    });
  }

  test("shows the accept without a reload while the sheet is open", async ({ page, baseURL }) => {
    await page.clock.install({ time: NOW });
    const server = await setUp(page, baseURL, "requested");
    await openFromHome(page);
    await expect(sheet(page).getByText("Waiting for Vlad to accept you")).toBeVisible();

    // Vlad accepts in his browser; the sheet asks again every few seconds.
    server.status = "accepted";
    await page.clock.runFor(POLL_MS);
    await expect(toast(page, "Vlad accepted you. You're in.")).toBeVisible();
    await expect(sheet(page).getByText("You're in", { exact: true })).toBeVisible();
  });

  test("shows the accept when you open the sheet again", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openFromHome(page);
    await sheet(page)
      .getByRole("radio", { name: /Defender/ })
      .click();
    await sheet(page).getByRole("button", { name: "Ask to join as defender" }).click();
    await expect(sheet(page).getByText("Waiting for Vlad to accept you")).toBeVisible();
    await closeSheet(page);

    server.status = "accepted";
    await page.reload();
    await card(page).click();
    await expect(toast(page, "Vlad accepted you. You're in.")).toBeVisible();
    await expect(sheet(page).getByText("You're in", { exact: true })).toBeVisible();
    await expect(card(page)).toContainText("You're in");
  });

  test("shows the organiser's notes as plain text, and reports them (COURTAL-214)", async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL);
    // The longest note: lines of its own, an address that must not become a link, and a word with no break.
    const start = "No slide tackles.\nexample.com is text here.\n";
    const notes = start + "w".repeat(200 - start.length);
    await page.route("**/api/v1/games/*/detail", (route: Route) =>
      route.fulfill({ json: { ...detail(null), notes } }),
    );
    const reports: unknown[] = [];
    await page.route("**/api/v1/reports", (route: Route) => {
      reports.push(route.request().postDataJSON());
      return route.fulfill({ status: 201, json: { id: GAME_ID, createdAt: "2026-12-10T13:00:00Z" } });
    });
    await openFromHome(page);
    const shown = sheet(page).getByRole("region", { name: "Notes for players" });
    await expect(shown.locator("p")).toHaveText(notes, { useInnerText: true });
    await expect(shown.getByRole("link")).toHaveCount(0);
    await shown.scrollIntoViewIfNeeded();
    await expectLayoutOk(page, { within: 'dialog[data-sheet="game"]' });
    const results = await new AxeBuilder({ page }).include('dialog[data-sheet="game"]').analyze();
    expect(results.violations).toEqual([]);

    await shown.getByRole("button", { name: "Report these notes" }).click();
    const report = page.locator('dialog[data-sheet="report"]');
    await expect(report.getByRole("heading", { name: "Report these notes" })).toBeVisible();
    await expect(report.getByRole("blockquote")).toContainText("No slide tackles.");
    await report.getByRole("radio").nth(1).check();
    await report.getByRole("button", { name: "Send report" }).click();
    await expect(toast(page, "Vlad")).toBeVisible();
    expect(reports).toEqual([{ gameId: GAME_ID, reason: "offensive" }]);
  });

  test("shows the photos the API sends, and the initial for one that does not load", async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL, "accepted");
    const photo = (userId: string) => `/api/v1/players/${userId}/photo?v=1`;
    // Vlad's and Cristi's photos are sent, Ana's is not. Cristi's was replaced meanwhile: 404.
    await page.route("**/api/v1/games/*/detail", (route: Route) => {
      const game = detail("accepted");
      const players = game.players.map((player) => ({
        ...player,
        avatarUrl: player.userId === VLAD_ID || player.userId === CRISTI_ID ? photo(player.userId) : null,
      }));
      return route.fulfill({ json: { ...game, players } });
    });
    await page.route("**/api/v1/players/*/photo?*", (route: Route) =>
      route.request().url().includes(VLAD_ID)
        ? route.fulfill({ contentType: "image/png", body: png(40, 40, [17, 120, 213]) })
        : route.fulfill({ status: 404, json: { status: 404 } }),
    );
    await openFromHome(page);
    const players = sheet(page).getByRole("list", { name: "Players" }).getByRole("listitem");
    await expect(players.nth(0).locator("img")).toHaveAttribute("src", photo(VLAD_ID));
    await expect(players.nth(1)).toContainText("Cristi");
    await expect(players.nth(1).locator("img")).toHaveCount(0);
    await expect(players.nth(2).locator("img")).toHaveCount(0);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="game"]' });
  });

  test("adds the game to the calendar once you have a spot", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await page.route(`**/api/v1/games/${GAME_ID}/calendar.ics`, (route: Route) =>
      route.fulfill({
        contentType: "text/calendar",
        headers: { "Content-Disposition": 'attachment; filename="courtal.ics"' },
        body: "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n",
      }),
    );
    await openFromHome(page);
    const add = sheet(page).getByRole("link", { name: "Add to calendar" });
    await expect(add).toHaveCount(0);

    server.status = "accepted";
    await page.reload();
    await expect(sheet(page).getByText("You're in", { exact: true })).toBeVisible();
    await expect(add).toHaveAttribute("href", `/api/v1/games/${GAME_ID}/calendar.ics`);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="game"]' });
    const download = page.waitForEvent("download");
    await add.click();
    expect((await download).url()).toContain(`/api/v1/games/${GAME_ID}/calendar.ics`);
    // The sheet stays open.
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
  });

  test("shows You're in with Leave, which asks first, and Group chat", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL, "accepted");
    await openFromHome(page);
    const s = sheet(page);

    await expect(s.getByText("You're in", { exact: true })).toBeVisible();
    await expect(s.getByRole("list", { name: "Players" })).toContainText("You");
    await expectLayoutOk(page, { within: 'dialog[data-sheet="game"]' });

    // The group chat opens on top, and closing it comes back to the game.
    await s.getByRole("button", { name: "Group chat" }).click();
    const chat = page.locator('dialog[data-sheet="chat"]');
    await expect(chat).toHaveAttribute("data-state", "open");
    await expect(page).toHaveURL(new RegExp(`game(:|%3A)${GAME_ID}.*chat(:|%3A)${GAME_ID}`));
    await page.keyboard.press("Escape");
    await expect(chat).toHaveCount(0);
    await expect(s).toHaveAttribute("data-state", "open");

    await s.getByRole("button", { name: "Leave this game" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Leave this game?" });
    await expect(confirm).toContainText("Vlad gets a message and your spot opens up.");
    await confirm.getByRole("button", { name: "Stay" }).click();
    await expect(confirm).toBeHidden();
    expect(server.spotDeleted).toBe(0);

    await s.getByRole("button", { name: "Leave this game" }).click();
    await confirm.getByRole("button", { name: "Leave" }).click();
    await expect(toast(page, "You left the game")).toBeVisible();
    await expect(s.getByRole("button", { name: "Pick a position first" })).toBeVisible();
    expect(server.spotDeleted).toBe(1);
  });

  test("a game you leave goes from your profile's list at once (COURTAL-317)", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL, "accepted");
    await page.route("**/api/v1/me/games?role=joined*", (route: Route) =>
      route.fulfill({
        json: {
          items:
            server.status === "accepted"
              ? [
                  {
                    id: GAME_ID,
                    title: "Football 6v6",
                    sportId: "football",
                    venue: FAGET,
                    startsAt: "2026-12-17T18:30:00Z",
                    status: "scheduled",
                    myStatus: "accepted",
                    organiserFirstName: "Vlad",
                    filled: 9,
                    total: 12,
                    waitingRequests: 0,
                  },
                ]
              : [],
          nextCursor: null,
        },
      }),
    );
    await page.goto(`/profile?sheet=game:${GAME_ID}`);
    const games = page.locator("section").filter({ has: page.getByRole("heading", { name: "Your games" }) });
    await expect(games).toContainText("Football 6v6");

    await sheet(page).getByRole("button", { name: "Leave this game" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Leave this game?" });
    await confirm.getByRole("button", { name: "Leave" }).click();
    await expect(toast(page, "You left the game")).toBeVisible();
    await expect(games).not.toContainText("Football 6v6");
  });

  test("leaving before the game's late time says nothing about it (COURTAL-192)", async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL, "accepted");
    await page.route(`**/api/v1/games/${GAME_ID}/detail`, (route: Route) =>
      route.fulfill({ json: { ...detail("accepted"), lateCancelHours: 24 } }),
    );
    await page.goto(`/?sheet=game:${GAME_ID}`);
    await sheet(page).getByRole("button", { name: "Leave this game" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Leave this game?" });
    await expect(confirm).toContainText("Vlad gets a message and your spot opens up.");
    await expect(confirm).not.toContainText("Cancelling now counts as late.");
  });

  test("leaving after the game's late time warns that it counts as late (COURTAL-192)", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL, "accepted");
    // The game starts on 17 December at 20:30 in Cluj; 24 hours before has passed.
    await page.clock.setFixedTime(new Date("2026-12-17T10:00:00Z"));
    await page.route(`**/api/v1/games/${GAME_ID}/detail`, (route: Route) =>
      route.fulfill({ json: { ...detail("accepted"), lateCancelHours: 24 } }),
    );
    await page.goto(`/?sheet=game:${GAME_ID}`);
    await sheet(page).getByRole("button", { name: "Leave this game" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Leave this game?" });
    await expect(confirm).toContainText("Cancelling now counts as late.");
    await expectLayoutOk(page, { within: '[role="alertdialog"]' });
    await confirm.getByRole("button", { name: "Leave" }).click();
    await expect.poll(() => server.spotDeleted).toBe(1);
  });

  test("shows the span of the players' levels on the card, when anyone has a level (COURTAL-194)", async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL);
    let span: { min: number; max: number } | null = { min: 2.8, max: 3.4 };
    await page.route("**/api/v1/open-games?*", (route: Route) =>
      route.fulfill({ json: { items: [{ ...openGame(null), playersLevel: span }], nextCursor: null } }),
    );
    await page.goto("/");
    await expect(card(page)).toContainText("Intermediate, players 2.8 to 3.4");
    await expectLayoutOk(page);

    span = null;
    await page.reload();
    await expect(card(page)).toContainText("Intermediate");
    await expect(card(page)).not.toContainText("players");
  });

  test("keeps the game on the sheet when a refresh fails, and goes on asking", async ({ page, baseURL }) => {
    await page.clock.install({ time: NOW });
    const server = await setUp(page, baseURL, "requested");
    await openFromHome(page);
    const s = sheet(page);
    await expect(s.getByText("Waiting for Vlad to accept you")).toBeVisible();

    // The next refreshes fail: the game stays, with no error in its place.
    let failing = true;
    let failed = 0;
    await page.route("**/api/v1/games/*/detail", (route: Route) => {
      if (!failing) return route.fallback();
      failed += 1;
      return route.fulfill({ status: 500, contentType: "application/problem+json", json: { status: 500 } });
    });
    await page.clock.runFor(POLL_MS);
    await expect.poll(() => failed).toBeGreaterThan(0);
    await expect(s.getByText("Waiting for Vlad to accept you")).toBeVisible();
    await expect(s.getByText("This game could not be loaded.")).toHaveCount(0);

    // The server answers again, and Vlad has accepted in the meantime.
    server.status = "accepted";
    failing = false;
    await page.clock.runFor(POLL_MS);
    await expect(toast(page, "Vlad accepted you. You're in.")).toBeVisible();
    await expect(s.getByText("You're in", { exact: true })).toBeVisible();
  });

  test("does not leave the game when Cancel is tapped after the organiser accepted", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL, "requested");
    await openFromHome(page);
    const s = sheet(page);
    await expect(s.getByText("Waiting for Vlad to accept you")).toBeVisible();

    // Vlad accepts, and Cancel is tapped before the sheet has heard of it.
    server.status = "accepted";
    await s.getByRole("button", { name: "Cancel your request" }).click();
    await expect(toast(page, "Vlad accepted you. You're in.")).toBeVisible();
    await expect(s.getByText("You're in", { exact: true })).toBeVisible();
    expect(server.spotDeleted).toBe(0);
    // Leaving now takes the question, as always.
    await s.getByRole("button", { name: "Leave this game" }).click();
    await expect(page.getByRole("alertdialog", { name: "Leave this game?" })).toBeVisible();
  });

  test("waits for a spot of a full game, and stops waiting (COURTAL-424)", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    let place: number | null = null;
    await page.route("**/api/v1/games/*/detail", (route: Route) =>
      route.fulfill({
        json: {
          ...detail(null),
          spotsOpen: 0,
          positionsEnabled: false,
          openPositions: [{ positionId: null, open: 0 }],
          myStatus: place ? "reserve" : null,
          myReservePlace: place,
        },
      }),
    );
    await page.route("**/api/v1/games/*/waiting-list", (route: Route) => {
      place = 1;
      return route.fulfill({ json: { gameId: detail(null).id, positionId: null, place } });
    });
    await page.route("**/api/v1/games/*/my-spot", (route: Route) => {
      place = null;
      return route.fulfill({ status: 204 });
    });
    await openFromHome(page);
    const s = sheet(page);
    await expect(s.getByText("This game is full.")).toBeVisible();
    await s.getByRole("button", { name: "Wait for a spot" }).click();
    await expect(s.getByText("You're waiting for a spot, number 1")).toBeVisible();
    await expectLayoutOk(page, { within: 'dialog[data-sheet="game"]' });
    await s.getByRole("button", { name: "Stop waiting" }).click();
    await expect(toast(page, "You're no longer waiting for a spot.")).toBeVisible();
    await expect(s.getByRole("button", { name: "Wait for a spot" })).toBeVisible();
  });

  test("says why a game takes no requests, instead of a picker and a button", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    let changes: Record<string, unknown> = { spotsOpen: 0, openPositions: [] };
    await page.route("**/api/v1/games/*/detail", (route: Route) =>
      route.fulfill({ json: { ...detail(null), ...changes } }),
    );
    await openFromHome(page);
    const s = sheet(page);
    await expect(s.getByText("This game is full.")).toBeVisible();
    await expect(s.getByRole("group", { name: "Pick your position" })).toHaveCount(0);
    await expect(s.getByRole("button", { name: /Ask to join|Pick a position/ })).toHaveCount(0);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="game"]' });

    await closeSheet(page);
    changes = { status: "cancelled", myStatus: "accepted" };
    await card(page).click();
    await expect(s.getByText("This game was cancelled.")).toBeVisible();
    await expect(s.getByRole("button", { name: "Leave this game" })).toHaveCount(0);

    await closeSheet(page);
    changes = { startsAt: null, endsAt: null };
    await card(page).click();
    await expect(
      s.getByText("This game has no time yet. Ask the organiser for the invite link."),
    ).toBeVisible();
    await expect(s.getByRole("button", { name: /Ask to join|Pick a position/ })).toHaveCount(0);
  });

  test("says what went wrong when asking fails, and shows how things are", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    let type = "position-full";
    await page.route("**/api/v1/games/*/join-requests", (route: Route) => {
      // Someone else's request for the position won, or your own request from another tab is there.
      if (type === "already-joined") server.status = "requested";
      return route.fulfill({
        status: 409,
        contentType: "application/problem+json",
        json: { type: `https://courtal.app/problems/${type}`, title: type, status: 409 },
      });
    });
    await openFromHome(page);
    const s = sheet(page);
    await s.getByRole("radio", { name: /Goalkeeper/ }).click();
    await s.getByRole("button", { name: "Ask to join as goalkeeper" }).click();
    await expect(toast(page, "That position just filled up. Pick another one.")).toBeVisible();
    await expect(s.getByRole("button", { name: "Ask to join as goalkeeper" })).toBeEnabled();

    type = "already-joined";
    await s.getByRole("button", { name: "Ask to join as goalkeeper" }).click();
    await expect(s.getByText("Waiting for Vlad to accept you")).toBeVisible();
    await expect(toast(page, "Your request could not be sent. Try again.")).toHaveCount(0);
  });

  test("shows a list loaded later on the card, not what the sheet saw before", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    // The lists say what the server says now.
    await page.route("**/api/v1/open-games?*", (route: Route) =>
      route.fulfill({ json: { items: [openGame(server.status)], nextCursor: null } }),
    );
    await openFromHome(page);
    await sheet(page)
      .getByRole("radio", { name: /Defender/ })
      .click();
    await sheet(page).getByRole("button", { name: "Ask to join as defender" }).click();
    await expect(sheet(page).getByText("Waiting for Vlad to accept you")).toBeVisible();
    await closeSheet(page);
    await expect(card(page)).toContainText("Pending");

    // Vlad accepts. The Games tab loads its list afresh, and that is what its card shows.
    server.status = "accepted";
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Games" }).click();
    await expect(page).toHaveURL(/\/games/);
    await page.getByRole("radiogroup", { name: "View" }).getByRole("radio", { name: "List" }).click();
    await expect(card(page)).toContainText("You're in");
  });

  test("goes to your Profile tab from your own row, with the sheet closed", async ({ page, baseURL }) => {
    await setUp(page, baseURL, "accepted");
    await openFromHome(page);
    await sheet(page).getByRole("button", { name: /^You/ }).click();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(sheet(page)).toBeHidden();
    // Back goes to Home as it was before the sheet, not to a sheet over Profile.
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(sheet(page)).toBeHidden();
    await expect(card(page)).toBeVisible();
  });

  test("tries a profile again that could not be loaded", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    let failing = true;
    await page.route("**/api/v1/players/*?*", (route: Route) =>
      failing
        ? route.fulfill({ status: 500, contentType: "application/problem+json", json: { status: 500 } })
        : route.fallback(),
    );
    await openFromHome(page);
    await sheet(page)
      .getByRole("button", { name: /^Cristi/ })
      .click();
    await expect(playerSheet(page).getByText("This profile could not be loaded.")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(playerSheet(page)).toBeHidden();
    failing = false;
    await sheet(page)
      .getByRole("button", { name: /^Cristi/ })
      .click();
    await expect(playerSheet(page).getByText("Usually plays defender")).toBeVisible();
    await expect(playerSheet(page).getByText("This profile could not be loaded.")).toHaveCount(0);
  });

  test("opens a player's profile on top, and closing it goes back to the game", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openFromHome(page);

    await sheet(page)
      .getByRole("button", { name: /^Cristi/ })
      .click();
    const p = playerSheet(page);
    await expect(p).toHaveAttribute("data-state", "open");
    await expect(page).toHaveURL(new RegExp(`sheet=player:${CRISTI_ID}:football`));
    expect(server.profilesAsked).toEqual([`${CRISTI_ID}:football`]);
    await expect(p.getByRole("heading", { name: "Cristi" })).toBeAttached();
    await expect(p.locator("dt", { hasText: "Games" }).locator("+ dd")).toHaveText("40");
    await expect(p.getByText("Football")).toBeVisible();
    // Their level in the game's sport, from its survey: not what they set before it.
    await expect(p.getByText("5.4", { exact: true })).toBeVisible();
    await expect(p).not.toContainText("Advanced");
    await expect(p.getByText("Usually plays defender")).toBeVisible();
    await expect(p).not.toContainText("@");
    await expectLayoutOk(page, { within: 'dialog[data-sheet="player"]' });
    const results = await new AxeBuilder({ page }).include('dialog[data-sheet="player"]').analyze();
    expect(results.violations).toEqual([]);

    await page.keyboard.press("Escape");
    await expect(p).toBeHidden();
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
    await expect(sheet(page).getByText("Organised by Vlad")).toBeVisible();
  });

  test("shows a profile without a level as Unleveled (decision D7)", async ({ page, baseURL }) => {
    await setUp(page, baseURL, "accepted");
    await openFromHome(page);
    // Works after joining too.
    await sheet(page).getByRole("button", { name: /^Ana/ }).click();
    const p = playerSheet(page);
    await expect(p.getByText("1 game on Courtal")).toBeVisible();
    await expect(p.getByText("Unleveled", { exact: true })).toBeVisible();
    for (const level of ["Beginner", "Intermediate", "Advanced"]) await expect(p).not.toContainText(level);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="player"]' });
    const results = await new AxeBuilder({ page }).include('dialog[data-sheet="player"]').analyze();
    expect(results.violations).toEqual([]);
  });

  test("opens from the Games tab, your own game too", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await page.goto("/games?view=list");
    // Your own game opens the same sheet, as the organiser sheet (organiser.spec.ts).
    await page.getByRole("button", { name: /^Tennis singles/ }).click();
    await expect(page).toHaveURL(new RegExp(`[?&]sheet=game(:|%3A)${MINE_ID}`));
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
    await closeSheet(page);

    await card(page).click();
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
    await expect(sheet(page).getByText("Organised by Vlad")).toBeVisible();
  });

  test("stays open through a reload", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await page.goto(`/games?sheet=game:${GAME_ID}`);
    await expect(sheet(page).getByText("Organised by Vlad")).toBeVisible();
  });

  test("works with the keyboard", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openFromHome(page);
    const s = sheet(page);
    await s.getByRole("radio", { name: /Goalkeeper/ }).focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowDown");
    await expect(s.getByRole("radio", { name: /Defender/ })).toBeChecked();
    await s.getByRole("button", { name: "Ask to join as defender" }).focus();
    await page.keyboard.press("Enter");
    await expect(s.getByText("Waiting for Vlad to accept you")).toBeVisible();
    expect(server.asked).toEqual([{ positionId: "def" }]);

    await s.getByRole("button", { name: /^Cristi/ }).focus();
    await page.keyboard.press("Enter");
    await expect(playerSheet(page)).toHaveAttribute("data-state", "open");
    await page.keyboard.press("Escape");
    await expect(playerSheet(page)).toBeHidden();
    await expect(s.getByRole("button", { name: /^Cristi/ })).toBeFocused();
  });
});

/** Your request for the game, as `GET /my-payment` answers it. */
const PAYMENT = {
  gameId: GAME_ID,
  title: "Football 6v6",
  organiserFirstName: "Vlad",
  amountRon: 29,
  method: "revolut",
  paymentDetails: "https://revolut.me/vladpop",
  paid: false,
  requestedAt: "2026-12-10T12:00:00Z",
};

test.describe("Your share of the cost (COURTAL-94)", () => {
  const share = (page: Page) => sheet(page).getByRole("group", { name: "Your share" });

  test("shows what you owe, to whom, and the Revolut link", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL, "accepted");
    server.payment = PAYMENT;
    await page.goto(`/games?sheet=game:${GAME_ID}`);
    await expect(share(page)).toBeVisible();
    await expect(share(page)).toContainText("29 RON");
    await expect(share(page)).toContainText("To Vlad by Revolut");
    await expect(share(page)).toContainText("Not paid yet");
    const pay = share(page).getByRole("link", { name: "Pay with Revolut" });
    await expect(pay).toHaveAttribute("href", "https://revolut.me/vladpop");
    await expect(pay).toHaveAttribute("target", "_blank");

    await expectLayoutOk(page, { within: 'dialog[data-sheet="game"]' });
    const results = await new AxeBuilder({ page }).include('dialog[data-sheet="game"]').analyze();
    expect(results.violations).toEqual([]);
  });

  test("says what changed since you paid, and before you leave whom to ask about it (COURTAL-395)", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL, "accepted");
    server.payment = { ...PAYMENT, paid: true, paidRon: 34, differenceRon: 5 };
    await page.goto(`/games?sheet=game:${GAME_ID}`);
    await expect(share(page)).toContainText("You paid 34 RON. Vlad gives you back 5 RON.");
    await sheet(page).getByRole("button", { name: "Leave this game" }).click();
    await expect(page.getByRole("alertdialog", { name: "Leave this game?" })).toContainText(
      "You already paid 34 RON. Talk to Vlad about the money.",
    );
  });

  test("shows the IBAN for a bank transfer, and that the organiser marked you as paid", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL, "accepted");
    server.payment = {
      ...PAYMENT,
      method: "transfer",
      paymentDetails: "RO49AAAA1B31007593840000",
      paid: true,
    };
    await page.goto(`/games?sheet=game:${GAME_ID}`);
    await expect(share(page)).toContainText("To Vlad by bank transfer");
    await expect(share(page).getByText("RO49AAAA1B31007593840000")).toBeVisible();
    await expect(share(page)).toContainText("Vlad marked you as paid");
    await expect(share(page).getByRole("link")).toHaveCount(0);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="game"]' });
  });

  test("shows nothing before the organiser sends requests", async ({ page, baseURL }) => {
    await setUp(page, baseURL, "accepted");
    await page.goto(`/games?sheet=game:${GAME_ID}`);
    await expect(sheet(page).getByText("Organised by Vlad")).toBeVisible();
    await expect(sheet(page).getByText("Your share")).toHaveCount(0);
  });

  test("never asks while you are not in the game", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL, "requested");
    server.payment = PAYMENT;
    const asked: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/my-payment")) asked.push(r.url());
    });
    await page.goto(`/games?sheet=game:${GAME_ID}`);
    await expect(sheet(page).getByText("Waiting for Vlad to accept you")).toBeVisible();
    await expect(sheet(page).getByText("Your share")).toHaveCount(0);
    expect(asked).toEqual([]);
  });
});

test.describe("Game sheet in Romanian", () => {
  test.use({ locale: "ro-RO" });

  test("shows the game and the join flow in Romanian", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await page.goto(`/games?sheet=game:${GAME_ID}`);
    const s = sheet(page);
    await expect(s.getByText("Organizat de Vlad")).toBeVisible();
    await expect(s.getByText("Joi 17 dec, 20:30-22:00")).toBeVisible();
    await expect(s.getByRole("group", { name: "Alege-ți poziția" })).toBeVisible();
    await expect(s.getByText("Vlad, organizator")).toBeVisible();
    await s.getByRole("radio", { name: /Portar/ }).click();
    await s.getByRole("button", { name: "Cere să intri ca portar" }).click();
    await expect(s.getByText("Aștepți ca Vlad să te accepte")).toBeVisible();
    await expectLayoutOk(page, { within: 'dialog[data-sheet="game"]' });
  });
  test("shows your share in Romanian", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL, "accepted");
    server.payment = { ...PAYMENT, method: "cash" };
    await page.goto(`/games?sheet=game:${GAME_ID}`);
    const share = sheet(page).getByRole("group", { name: "Partea ta" });
    await expect(share).toContainText("29 RON");
    await expect(share).toContainText("Către Vlad, în numerar");
    await expect(share).toContainText("Încă neplătit");
    await expectLayoutOk(page, { within: 'dialog[data-sheet="game"]' });
  });
});
