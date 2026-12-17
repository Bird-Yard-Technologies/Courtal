import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * Signing up for a game of your group (COURTAL-162, F3). The tests play the backend with page.route and keep
 * your place in the game, so "I'm in", "Not this week" and Leave change what the next answer says. The time
 * is fixed at Tuesday 15 December 2026, 19:00 in Cluj; the game is Mircea's volleyball on Thursday 17
 * December at 20:00, whose sign-up closes on Wednesday at 20:00 and turns late on Wednesday at 22:00.
 */

const GAME_ID = "9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c";
const ME_ID = "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63";

type Place = null | "signed_up" | "reserve" | "accepted" | "declined_week";

type Server = {
  myStatus: Place;
  state: "not_open" | "open" | "decided";
  /** What "I'm in" leads to: the list is decided at once after the close. */
  signUpGives: "signed_up" | "reserve" | "accepted";
  reason: string | null;
  sent: unknown[];
  noes: number;
  left: number;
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
  startsAt: "2026-12-17T18:00:00Z",
  endsAt: "2026-12-17T19:30:00Z",
  lengthMinutes: 90,
  spotsOpen: 4,
  openPositions: [{ positionId: null, open: 4 }],
  organiser: person("Mircea", true),
  players: [person("Mircea", true), person("Ana")],
  myStatus: server.myStatus,
  myReservePlace: server.myStatus === "reserve" ? 2 : null,
  groupId: "6b1f0c2e-8a4d-4f3b-9c7e-2d5a8b1c4e6f",
  signUp: {
    state: server.state,
    opensAt: "2026-12-15T16:00:00Z",
    closesAt: "2026-12-16T18:00:00Z",
    lateAfter: "2026-12-16T20:00:00Z",
    prioritySubgroup: null,
    myPositionId: null,
    myReason: server.myStatus === "reserve" ? server.reason : null,
    belowMinimum: null,
  },
  mySpotOffers: [],
  myAttendance: null,
  lateCancelHours: null,
  myLeftLate: false,
});

async function setUp(
  page: Page,
  changes: Partial<Server> = {},
  now = "2026-12-15T17:00:00Z",
): Promise<Server> {
  const server: Server = {
    myStatus: null,
    state: "open",
    signUpGives: "signed_up",
    reason: null,
    sent: [],
    noes: 0,
    left: 0,
    ...changes,
  };
  await page.clock.setFixedTime(new Date(now));
  await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: ME }));
  await page.route("**/api/v1/auth/csrf", (route: Route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/open-games?*", (route: Route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route("**/api/v1/me/games?*", (route: Route) => {
    const role = new URL(route.request().url()).searchParams.get("role");
    const waiting = role === "joined" && server.myStatus === null && server.state !== "not_open";
    const items = waiting
      ? [
          {
            id: GAME_ID,
            title: "Volleyball 6v6",
            sportId: "volleyball",
            venue: { id: "unirea", name: "Baza Sportivă Unirea" },
            startsAt: "2026-12-17T18:00:00Z",
            status: "scheduled",
            myStatus: null,
            organiserFirstName: "Mircea",
            filled: 8,
            total: 12,
            waitingRequests: 0,
            myReservePlace: null,
            signUpClosesAt: "2026-12-16T18:00:00Z",
          },
        ]
      : [];
    return route.fulfill({ json: { items, nextCursor: null } });
  });
  await page.route(`**/api/v1/games/${GAME_ID}/detail`, (route: Route) =>
    route.fulfill({ json: detail(server) }),
  );
  await page.route(`**/api/v1/games/${GAME_ID}/sign-up`, (route: Route) => {
    server.sent.push(route.request().postDataJSON());
    server.myStatus = server.signUpGives;
    return route.fulfill({ json: detail(server) });
  });
  await page.route(`**/api/v1/games/${GAME_ID}/not-this-week`, (route: Route) => {
    server.noes += 1;
    server.myStatus = "declined_week";
    return route.fulfill({ json: detail(server) });
  });
  await page.route(`**/api/v1/games/${GAME_ID}/my-spot`, (route: Route) => {
    server.left += 1;
    server.myStatus = "declined_week";
    return route.fulfill({ status: 204 });
  });
  return server;
}

const SHEET = 'dialog[data-sheet="game"]';
const sheet = (page: Page) => page.locator(SHEET);

async function openGame(page: Page) {
  await page.goto(`/games?view=list&sheet=game:${GAME_ID}`);
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
  await expect(sheet(page).getByText("Organised by Mircea")).toBeVisible();
}

test.describe("Signing up for a group's game", () => {
  test("shows the game on the Games tab until you answer, with until when", async ({ page }) => {
    await setUp(page);
    await page.goto("/games?view=list");
    const signUp = page.getByRole("region", { name: "Sign up" });
    await expect(signUp.getByRole("button", { name: /^Volleyball 6v6/ })).toContainText(
      "Sign up by Wed 20:00",
    );
    await expectLayoutOk(page);
    await signUp.getByRole("button", { name: /^Volleyball 6v6/ }).click();
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
  });

  test("signs up, and waits for the list", async ({ page }) => {
    const server = await setUp(page);
    await openGame(page);
    await expect(sheet(page).getByText("Sign-up closes Wed 16 Dec, 20:00")).toBeVisible();
    await expectLayoutOk(page, { within: SHEET });
    const results = await new AxeBuilder({ page }).include(SHEET).analyze();
    expect(results.violations).toEqual([]);

    await sheet(page).getByRole("button", { name: "I'm in" }).click();
    await expect(sheet(page).getByText("Waiting for the list")).toBeVisible();
    await expect(sheet(page).getByText("The list is decided Wed 16 Dec, 20:00.")).toBeVisible();
    expect(server.sent).toEqual([{ positionId: null }]);
  });

  test("says no for this week, and can still sign up", async ({ page }) => {
    const server = await setUp(page);
    await openGame(page);
    await sheet(page).getByRole("button", { name: "Not this week" }).click();
    await expect(sheet(page).getByText("You said not this week.")).toBeVisible();
    await expect(sheet(page).getByRole("button", { name: "Not this week" })).toHaveCount(0);
    expect(server.noes).toBe(1);
    await sheet(page).getByRole("button", { name: "I'm in" }).click();
    await expect(sheet(page).getByText("Waiting for the list")).toBeVisible();
  });

  test("shows when sign-up opens, and no buttons before it does", async ({ page }) => {
    await setUp(page, { state: "not_open" });
    await openGame(page);
    await expect(sheet(page).getByText("Sign-up opens Tue 15 Dec, 18:00")).toBeVisible();
    await expect(sheet(page).getByRole("button", { name: "I'm in" })).toHaveCount(0);
  });

  test("becomes a reserve after the close, with the reason the rule put you lower", async ({ page }) => {
    await setUp(page, { state: "decided", signUpGives: "reserve", reason: "cancelled_late_last_time" });
    await openGame(page);
    await sheet(page).getByRole("button", { name: "I'm in" }).click();
    await expect(sheet(page).getByText("You're a reserve, number 2")).toBeVisible();
    await expect(sheet(page).getByText("Cancelled late last time")).toBeVisible();
    await expectLayoutOk(page, { within: SHEET });
  });

  test("gets a spot at the close", async ({ page }) => {
    await setUp(page, { myStatus: "accepted", state: "decided" });
    await openGame(page);
    await expect(sheet(page).getByText("You're in")).toBeVisible();
    await expect(sheet(page).getByRole("button", { name: "Group chat" })).toBeVisible();
  });

  test("warns that leaving counts as late after the late time", async ({ page }) => {
    const server = await setUp(page, { myStatus: "accepted", state: "decided" }, "2026-12-16T21:00:00Z");
    await openGame(page);
    await sheet(page)
      .getByRole("button", { name: /^Leave/ })
      .click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("Cancelling now counts as late.");
    await confirm.getByRole("button", { name: "Leave" }).click();
    await expect.poll(() => server.left).toBe(1);
  });

  test("does not warn before the late time", async ({ page }) => {
    await setUp(page, { myStatus: "signed_up" });
    await openGame(page);
    await sheet(page)
      .getByRole("button", { name: /^Leave/ })
      .click();
    await expect(page.getByRole("alertdialog")).not.toContainText("Cancelling now counts as late.");
  });

  test("works with the keyboard", async ({ page }) => {
    const server = await setUp(page);
    await openGame(page);
    await sheet(page).getByRole("button", { name: "I'm in" }).focus();
    await page.keyboard.press("Enter");
    await expect(sheet(page).getByText("Waiting for the list")).toBeVisible();
    expect(server.sent).toHaveLength(1);
  });
});

test.describe("Signing up in Romanian", () => {
  test.use({ locale: "ro-RO" });

  test("signs up in Romanian", async ({ page }) => {
    await setUp(page);
    await page.goto(`/games?view=list&sheet=game:${GAME_ID}`);
    await expect(sheet(page).getByText("Înscrierea se închide mie 16 dec, 20:00")).toBeVisible();
    await sheet(page).getByRole("button", { name: "Particip" }).click();
    await expect(sheet(page).getByText("Aștepți lista")).toBeVisible();
    await expectLayoutOk(page, { within: SHEET });
  });
});
