import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * Taking a spot offered to you (COURTAL-164, F4). The `spot_offer` notification opens the game sheet from
 * Home (`/?sheet=game:{id}`, as the service worker does). The tests play the backend with page.route. The
 * time is Thursday 17 December 2026, 15:00 in Cluj; the game is Mircea's volleyball that evening at 20:00,
 * where you are a reserve and a spot opened.
 */

const GAME_ID = "9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c";
const OFFER_ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const ME_ID = "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63";
const NOW = "2026-12-17T13:00:00Z";
const STARTS = "2026-12-17T18:00:00Z";

type Server = {
  myStatus: "reserve" | "accepted";
  offered: boolean;
  /** What "Take the spot" answers: the spot, or a problem type. */
  take: "ok" | "offer-taken" | "offer-expired";
  taken: number;
};

const ME = {
  id: ME_ID,
  email: "iarina@example.com",
  emailConfirmedAt: "2026-11-01T10:05:00Z",
  firstName: "Iarina",
  lastName: null,
  cityId: "cluj",
  place: null,
  location: null,
  mainSport: "all",
  language: "en",
  avatarUrl: null,
  sports: [],
  signInMethods: ["email"],
  createdAt: "2026-11-01T10:00:00Z",
};

const person = (firstName: string, organiser = false) => ({
  membershipId: null,
  userId: `${firstName === "Mircea" ? "1" : "2"}0000000-1111-4111-8111-111111111111`,
  firstName,
  initial: firstName.charAt(0),
  level: 4.2,
  levelId: "int",
  gamesPlayed: 30,
  positionId: null,
  organiser,
  guest: false,
  leftLate: false,
  preferredPositionId: null,
});

const offer = {
  id: OFFER_ID,
  gameId: GAME_ID,
  title: "Volleyball 6v6",
  sportId: "volleyball",
  venue: { id: "unirea", name: "Baza Sportivă Unirea" },
  startsAt: STARTS,
  positionId: null,
  wave: 1,
  nextWaveAt: "2026-12-17T13:30:00Z",
  expiresAt: STARTS,
};

const detail = (server: Server) => ({
  id: GAME_ID,
  code: "V6MRGM",
  status: "scheduled",
  title: "Volleyball 6v6",
  sportId: "volleyball",
  formatId: "6v6",
  positionsEnabled: false,
  levelId: "int",
  venue: { id: "unirea", name: "Baza Sportivă Unirea" },
  court: "have",
  startsAt: STARTS,
  endsAt: "2026-12-17T19:30:00Z",
  lengthMinutes: 90,
  spotsOpen: server.myStatus === "accepted" ? 0 : 1,
  openPositions: [{ positionId: null, open: server.myStatus === "accepted" ? 0 : 1 }],
  organiser: person("Mircea", true),
  players: [person("Mircea", true), person("Ana")],
  myStatus: server.myStatus,
  myReservePlace: server.myStatus === "reserve" ? 1 : null,
  groupId: "6b1f0c2e-8a4d-4f3b-9c7e-2d5a8b1c4e6f",
  signUp: {
    state: "decided",
    opensAt: "2026-12-15T16:00:00Z",
    closesAt: "2026-12-16T18:00:00Z",
    lateAfter: "2026-12-16T20:00:00Z",
    prioritySubgroup: null,
    myPositionId: null,
    myReason: null,
    belowMinimum: null,
  },
  mySpotOffers: server.offered ? [offer] : [],
  myAttendance: null,
  lateCancelHours: null,
  myLeftLate: false,
});

async function setUp(page: Page, changes: Partial<Server> = {}): Promise<Server> {
  const server: Server = { myStatus: "reserve", offered: true, take: "ok", taken: 0, ...changes };
  await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: ME }));
  await page.route("**/api/v1/auth/csrf", (route: Route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/open-games?*", (route: Route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route("**/api/v1/me/games?*", (route: Route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route(`**/api/v1/games/${GAME_ID}/detail`, (route: Route) =>
    route.fulfill({ json: detail(server) }),
  );
  await page.route(`**/api/v1/games/${GAME_ID}/chat`, (route: Route) =>
    route.fulfill({
      json: {
        chatId: "5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b",
        gameId: GAME_ID,
        title: "Volleyball 6v6",
        sportId: "volleyball",
        startsAt: STARTS,
        players: [],
        messages: [],
        nextCursor: null,
        lastReadMessageId: null,
      },
    }),
  );
  await page.route(`**/api/v1/games/${GAME_ID}/spot-offers/${OFFER_ID}/take`, (route: Route) => {
    server.taken += 1;
    if (server.take !== "ok") {
      // Someone else took it, or the game started: the offer is gone from the game sheet.
      server.offered = false;
      return route.fulfill({
        status: 409,
        contentType: "application/problem+json",
        body: JSON.stringify({
          type: `https://courtal.app/problems/${server.take}`,
          title: server.take,
          status: 409,
        }),
      });
    }
    server.offered = false;
    server.myStatus = "accepted";
    return route.fulfill({ json: detail(server) });
  });
  return server;
}

const SHEET = 'dialog[data-sheet="game"]';
const sheet = (page: Page) => page.locator(SHEET);
const offerCard = (page: Page) => sheet(page).getByRole("region", { name: "A spot is free for you" });
const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });

/** Opens the game sheet as the `spot_offer` notification does. */
async function openFromNotification(page: Page) {
  await page.goto(`/?sheet=game:${GAME_ID}`);
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
}

test.describe("Taking an offered spot", () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date(NOW));
  });

  test("shows the offer at the top, and takes the spot into the game's chat", async ({ page }) => {
    const server = await setUp(page);
    await openFromNotification(page);
    const card = offerCard(page);
    await expect(card).toBeVisible();
    await expect(card).toContainText("Volleyball 6v6, Thu 17 Dec, 20:00");
    await expect(card).toContainText("The offer ends Thu 17 Dec, 20:00. The first to take it gets the spot.");
    await expect(card).toBeInViewport();
    await expectLayoutOk(page, { within: SHEET });
    const results = await new AxeBuilder({ page }).include(SHEET).analyze();
    expect(results.violations).toEqual([]);

    await card.getByRole("button", { name: "Take the spot" }).click();
    await expect(toast(page, "You're in")).toBeVisible();
    await expect(page.locator('dialog[data-sheet="chat"]')).toHaveAttribute("data-state", "open");
    expect(server.taken).toBe(1);
    await page.keyboard.press("Escape");
    await expect(offerCard(page)).toHaveCount(0);
    await expect(sheet(page).getByText("You're in", { exact: true })).toBeVisible();
  });

  test("says when someone took the spot first, and the offer goes", async ({ page }) => {
    await setUp(page, { take: "offer-taken" });
    await openFromNotification(page);
    await offerCard(page).getByRole("button", { name: "Take the spot" }).click();
    await expect(toast(page, "Someone took this spot first.")).toBeVisible();
    await expect(offerCard(page)).toHaveCount(0);
    // Still a reserve.
    await expect(sheet(page).getByText("You're a reserve, number 1")).toBeVisible();
  });

  test("shows an offer that ended with a plain line and no button", async ({ page }) => {
    await setUp(page, { take: "offer-expired" });
    await openFromNotification(page);
    await offerCard(page).getByRole("button", { name: "Take the spot" }).click();
    const ended = sheet(page).getByRole("region", { name: "This offer has ended" });
    await expect(ended).toBeVisible();
    await expect(ended.getByRole("button")).toHaveCount(0);
    await expectLayoutOk(page, { within: SHEET });
  });

  test("ends the offer when the game starts while the sheet is open", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-17T17:59:00Z") });
    await setUp(page);
    await openFromNotification(page);
    await expect(offerCard(page).getByRole("button", { name: "Take the spot" })).toBeVisible();
    await page.clock.runFor(61_000);
    await expect(sheet(page).getByRole("region", { name: "This offer has ended" })).toBeVisible();
    await expect(sheet(page).getByRole("button", { name: "Take the spot" })).toHaveCount(0);
  });

  test("takes the spot with the keyboard", async ({ page }) => {
    const server = await setUp(page);
    await openFromNotification(page);
    await offerCard(page).getByRole("button", { name: "Take the spot" }).focus();
    await page.keyboard.press("Enter");
    await expect(toast(page, "You're in")).toBeVisible();
    expect(server.taken).toBe(1);
  });
});

test.describe("Taking an offered spot in Romanian", () => {
  test.use({ locale: "ro-RO" });

  test("shows the offer in Romanian", async ({ page }) => {
    await page.clock.setFixedTime(new Date(NOW));
    await setUp(page);
    await page.goto(`/?sheet=game:${GAME_ID}`);
    const card = sheet(page).getByRole("region", { name: "E un loc liber pentru tine" });
    await expect(card.getByRole("button", { name: "Ia locul" })).toBeVisible();
    await expectLayoutOk(page, { within: SHEET });
  });
});
