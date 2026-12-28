import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * Who came and who paid (COURTAL-165, F5). From the game's start, "Split the cost" on the organiser sheet is
 * one list: each player with Came, Did not come or Cancelled late, and Paid. The group sheet has "Not paid
 * yet". The tests play the backend with page.route and keep the list. The time is Saturday 12 December 2026,
 * 21:00 in Cluj, an hour after your Football 6v6 at Făget started.
 */

const ME_ID = "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63";
const GAME_ID = "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a";
const GROUP_ID = "6b1f0c2e-8a4d-4f3b-9c7e-2d5a8b1c4e6f";
const NOW = "2026-12-12T19:00:00Z";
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

type Attendance = "came" | "no_show" | "late_cancel";
type Payer = {
  n: number;
  firstName: string;
  attendance: Attendance;
  paid: boolean;
  /** Left after the late time (COURTAL-211): out of the split until the organiser includes them. */
  lateLeaver?: boolean;
  inSplit?: boolean;
};

type Server = {
  payers: Payer[];
  calls: string[];
  /** Answers including a late leaver with an error. */
  failInclude?: boolean;
  /** "Not paid yet" on the group sheet: member, game and amount. */
  unpaid: { member: string; game: string; title: string; startsAt: string; amount: number }[];
};

const membership = (n: number) => `0000000${n}-2222-4222-8222-222222222222`;
const user = (n: number) => `0000000${n}-1111-4111-8111-111111111111`;

function fresh(): Server {
  return {
    payers: [
      { n: 2, firstName: "Andrei", attendance: "came", paid: false },
      { n: 3, firstName: "Sorin", attendance: "came", paid: true },
      { n: 4, firstName: "Mara", attendance: "late_cancel", paid: false, lateLeaver: true, inSplit: false },
    ],
    calls: [],
    unpaid: [
      { member: "Andrei", game: "a1", title: "Volleyball 6v6", startsAt: "2026-12-03T18:00:00Z", amount: 25 },
      { member: "Andrei", game: "a2", title: "Volleyball 6v6", startsAt: "2026-12-10T18:00:00Z", amount: 25 },
      { member: "Dan", game: "d1", title: "Volleyball 6v6", startsAt: "2026-12-10T18:00:00Z", amount: 25 },
    ],
  };
}

/** The organiser, the players with a spot and the late leavers who were included. */
const sharers = (server: Server) => 1 + server.payers.filter((p) => p.inSplit !== false).length;

const costSplit = (server: Server) => ({
  priceRon: 240,
  method: "revolut",
  paymentDetails: "https://revolut.me/iarina",
  filledSpots: sharers(server),
  shareRon: Math.ceil(240 / sharers(server)),
  requestsSentAt: "2026-12-12T19:00:00Z",
  players: server.payers.map((p) => ({
    membershipId: membership(p.n),
    userId: user(p.n),
    firstName: p.firstName,
    paid: p.paid,
    requested: true,
    attendance: p.attendance,
    lateLeaver: p.lateLeaver ?? false,
    inSplit: p.inSplit ?? true,
  })),
});

const summary = (n: number, firstName: string, organiser = false) => ({
  membershipId: membership(n),
  userId: n === 1 ? ME_ID : user(n),
  firstName,
  initial: firstName.charAt(0),
  level: 3.8,
  levelId: "int",
  gamesPlayed: 12,
  positionId: null,
  organiser,
  guest: false,
  leftLate: false,
  preferredPositionId: null,
});

const core = {
  id: GAME_ID,
  code: "7KQ2WD",
  status: "scheduled",
  title: "Football 6v6",
  sportId: "football",
  formatId: "6v6",
  positionsEnabled: false,
  levelId: "int",
  venue: { id: "faget", name: "Făget Sport Arena" },
  court: "have",
  startsAt: "2026-12-12T18:00:00Z",
  endsAt: "2026-12-12T19:30:00Z",
  lengthMinutes: 90,
  spotsOpen: 9,
  groupId: null,
};

const detail = (myStatus: "organiser" | "accepted") => ({
  ...core,
  openPositions: [{ positionId: null, open: 9 }],
  organiser: summary(1, "Iarina", true),
  players: [summary(1, "Iarina", true), summary(2, "Andrei"), summary(3, "Sorin")],
  myStatus,
  myReservePlace: null,
  openToEveryone: false,
  requests: [],
  signUp: null,
  mySpotOffers: [],
  myAttendance: myStatus === "accepted" ? "came" : null,
  lateCancelHours: null,
  myLeftLate: false,
});

const game = {
  ...core,
  inviteLink: "https://courtal.ro/g/7KQ2WD",
  cityId: "cluj",
  candidateDays: [],
  timeWindowIds: [],
  repeat: "once",
  openToEveryone: false,
  publicPositionIds: [],
  linkJoin: "instant",
  roster: [],
  createdAt: "2026-12-08T10:00:00Z",
};

const unpaidJson = (server: Server) => {
  const names = [...new Set(server.unpaid.map((u) => u.member))];
  const members = names.map((name, i) => {
    const games = server.unpaid.filter((u) => u.member === name);
    return {
      memberId: `0000000${i}-3333-4333-8333-333333333333`,
      userId: user(5 + i),
      firstName: name,
      initial: name.charAt(0),
      totalRon: games.reduce((sum, g) => sum + g.amount, 0),
      games: games.map((g) => ({
        gameId: `${g.game.padEnd(8, "0")}-5555-4555-8555-555555555555`,
        membershipId: `${g.game.padEnd(8, "0")}-6666-4666-8666-666666666666`,
        title: g.title,
        startsAt: g.startsAt,
        amountRon: g.amount,
        requestedAt: g.startsAt,
      })),
    };
  });
  members.sort((a, b) => b.totalRon - a.totalRon);
  return { totalRon: server.unpaid.reduce((sum, u) => sum + u.amount, 0), members };
};

async function setUp(
  page: Page,
  baseURL: string | undefined,
  myStatus: "organiser" | "accepted" = "organiser",
) {
  const server = fresh();
  await page.context().addCookies([{ name: "courtal_session", value: "e2e", url: baseURL! }]);
  await page.clock.setFixedTime(new Date(NOW));
  await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: ME }));
  await page.route("**/api/v1/auth/csrf", (route: Route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/open-games?*", (route: Route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route("**/api/v1/chats?*", (route: Route) =>
    route.fulfill({ json: { items: [], nextCursor: null, unreadCount: 0 } }),
  );
  await page.route("**/api/v1/me/played-with", (route: Route) => route.fulfill({ json: [] }));
  await page.route("**/api/v1/me/games?*", (route: Route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route(`**/api/v1/games/${GAME_ID}`, (route: Route) => route.fulfill({ json: game }));
  await page.route(`**/api/v1/games/${GAME_ID}/detail`, (route: Route) =>
    route.fulfill({ json: detail(myStatus) }),
  );
  await page.route(`**/api/v1/games/${GAME_ID}/cost-split`, (route: Route) => {
    server.calls.push("cost-split");
    return myStatus === "organiser"
      ? route.fulfill({ json: costSplit(server) })
      : route.fulfill({ status: 404, contentType: "application/problem+json", body: "{}" });
  });
  await page.route(`**/api/v1/games/${GAME_ID}/my-payment`, (route: Route) =>
    route.fulfill({
      json: {
        gameId: GAME_ID,
        title: "Football 6v6",
        amountRon: 80,
        method: "revolut",
        paymentDetails: "https://revolut.me/iarina",
        organiserFirstName: "Iarina",
        paid: false,
        requestedAt: "2026-12-12T19:00:00Z",
      },
    }),
  );
  await page.route(`**/api/v1/games/${GAME_ID}/attendance/*`, (route: Route) => {
    const membershipId = new URL(route.request().url()).pathname.split("/").pop()!;
    const { attendance } = route.request().postDataJSON() as { attendance: Attendance };
    server.calls.push(`attendance ${membershipId} ${attendance}`);
    const payer = server.payers.find((p) => membership(p.n) === membershipId)!;
    payer.attendance = attendance;
    return route.fulfill({ json: costSplit(server) });
  });
  await page.route(`**/api/v1/games/${GAME_ID}/cost-split/late-leavers/*`, (route: Route) => {
    const membershipId = new URL(route.request().url()).pathname.split("/").pop()!;
    const { inSplit } = route.request().postDataJSON() as { inSplit: boolean };
    server.calls.push(`in split ${membershipId} ${inSplit}`);
    if (server.failInclude) return route.fulfill({ status: 500, json: { status: 500 } });
    server.payers.find((p) => membership(p.n) === membershipId)!.inSplit = inSplit;
    return route.fulfill({ json: costSplit(server) });
  });
  await page.route("**/api/v1/games/*/cost-split/players/*", (route: Route) => {
    const url = new URL(route.request().url()).pathname;
    const membershipId = url.split("/").pop()!;
    const { paid } = route.request().postDataJSON() as { paid: boolean };
    server.calls.push(`paid ${membershipId} ${paid}`);
    const payer = server.payers.find((p) => membership(p.n) === membershipId);
    if (payer) payer.paid = paid;
    server.unpaid = server.unpaid.filter(
      (u) => `${u.game.padEnd(8, "0")}-6666-4666-8666-666666666666` !== membershipId,
    );
    return route.fulfill({ json: costSplit(server) });
  });
  await page.route(`**/api/v1/groups/${GROUP_ID}`, (route: Route) =>
    route.fulfill({
      json: {
        id: GROUP_ID,
        name: "Volei de joi",
        sportId: "volleyball",
        cityId: "cluj",
        organiserFirstName: "Iarina",
        memberCount: 3,
        myRole: "organiser",
        linkJoin: "approval",
        signUp: {
          rule: "first_come",
          lastAfterLateCancel: false,
          opensAt: { daysBefore: 2, time: "18:00" },
          closesAt: { daysBefore: 1, time: "20:00" },
          lateAfter: { daysBefore: 1, time: "22:00" },
          waveMinutes: 60,
          lastWave: "nobody",
        },
        code: "VJ7K2Q",
        inviteLink: "https://courtal.app/j/VJ7K2Q",
        waitingRequests: 0,
        nextGame: null,
        createdAt: "2026-12-01T10:00:00Z",
      },
    }),
  );
  await page.route(`**/api/v1/groups/${GROUP_ID}/members`, (route: Route) =>
    route.fulfill({
      json: {
        members: [
          {
            memberId: "00000001-3333-4333-8333-333333333333",
            userId: ME_ID,
            firstName: "Iarina",
            initial: "I",
            level: 3.6,
            organiser: true,
            subgroup: null,
            joinedAt: "2026-12-01T10:00:00Z",
          },
        ],
        requests: [],
      },
    }),
  );
  await page.route(`**/api/v1/groups/${GROUP_ID}/unpaid`, (route: Route) =>
    route.fulfill({ json: unpaidJson(server) }),
  );
  return server;
}

const SHEET = 'dialog[data-sheet="game"]';
const sheet = (page: Page) => page.locator(SHEET);
const list = (page: Page) => sheet(page).getByRole("list", { name: "Who came and who paid" });
const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });

async function openGame(page: Page) {
  await page.goto(`/games?view=list&sheet=game:${GAME_ID}`);
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
}

test.describe("A player who left late, in the split (COURTAL-211)", () => {
  const include = (page: Page) => list(page).getByRole("switch", { name: "Include Mara in the split" });

  test("is out of it until the organiser includes them, and everyone's share follows", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    await openGame(page);
    const mara = list(page).getByRole("listitem").filter({ hasText: "Mara" });
    await expect(mara).toContainText("Left late");
    await expect(include(page)).not.toBeChecked();
    await expect(include(page)).toHaveAccessibleDescription("They get a payment request, not a charge.");
    // Only for who left late.
    await expect(list(page).getByRole("switch")).toHaveCount(1);
    await expect(sheet(page).getByText("Each of 3 players pays")).toBeVisible();
    await expect(sheet(page).getByText("80 RON")).toBeVisible();
    await include(page).scrollIntoViewIfNeeded();
    await expectLayoutOk(page, { within: SHEET });
    const results = await new AxeBuilder({ page }).include(SHEET).analyze();
    expect(results.violations).toEqual([]);

    await include(page).click();
    await expect(include(page)).toBeChecked();
    await expect(sheet(page).getByText("Each of 4 players pays")).toBeVisible();
    await expect(sheet(page).getByText("60 RON")).toBeVisible();

    // Left out again, with the keyboard.
    await include(page).press("Space");
    await expect(include(page)).not.toBeChecked();
    await expect(sheet(page).getByText("80 RON")).toBeVisible();
    expect(server.calls.filter((call) => call.startsWith("in split"))).toEqual([
      `in split ${membership(4)} true`,
      `in split ${membership(4)} false`,
    ]);
  });

  test("stays out when the choice could not be saved", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    server.failInclude = true;
    await openGame(page);
    await include(page).click();
    await expect(toast(page, "The cost split could not be saved. Try again.")).toBeVisible();
    await expect(include(page)).not.toBeChecked();
    await expect(sheet(page).getByText("Each of 3 players pays")).toBeVisible();
  });

  test("sees their request on the game sheet, like any player", async ({ page, baseURL }) => {
    await setUp(page, baseURL, "accepted");
    await page.route(`**/api/v1/games/${GAME_ID}/detail`, (route: Route) =>
      route.fulfill({
        json: {
          ...detail("accepted"),
          status: "finished",
          myStatus: null,
          myAttendance: null,
          myLeftLate: true,
        },
      }),
    );
    await openGame(page);
    const share = sheet(page).getByRole("group", { name: "Your share" });
    await expect(share).toContainText("80 RON");
    await expect(share).toContainText("To Iarina by Revolut");
    await share.scrollIntoViewIfNeeded();
    await expectLayoutOk(page, { within: SHEET });
  });
});

test.describe("Who came and who paid, on the organiser sheet", () => {
  test("lists each player with whether they came and paid, and marks a no-show", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    await openGame(page);
    const rows = list(page).getByRole("listitem");
    await expect(rows).toHaveCount(3);
    await expect(list(page).getByRole("combobox", { name: "Attendance: Andrei" })).toHaveValue("came");
    await expect(list(page).getByRole("combobox", { name: "Attendance: Mara" })).toHaveValue("late_cancel");
    await expect(
      sheet(page).getByText("The money goes from each player to you, outside Courtal."),
    ).toBeVisible();

    await list(page).getByRole("combobox", { name: "Attendance: Andrei" }).selectOption("no_show");
    await expect(list(page).getByRole("combobox", { name: "Attendance: Andrei" })).toHaveValue("no_show");
    expect(server.calls).toContain(`attendance ${membership(2)} no_show`);
    // Send a reminder stays as it was.
    await expect(sheet(page).getByRole("button", { name: "Send a reminder" })).toBeVisible();

    await list(page).scrollIntoViewIfNeeded();
    await expectLayoutOk(page, { within: SHEET });
    const results = await new AxeBuilder({ page }).include(SHEET).analyze();
    expect(results.violations).toEqual([]);
  });

  test("marks a player as paid from the game", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openGame(page);
    await list(page).getByRole("button", { name: "Andrei, not paid" }).click();
    await expect(list(page).getByRole("button", { name: "Andrei, paid" })).toBeVisible();
    expect(server.calls).toContain(`paid ${membership(2)} true`);
  });

  test("changes attendance with the keyboard", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openGame(page);
    const select = list(page).getByRole("combobox", { name: "Attendance: Mara" });
    await select.focus();
    await select.selectOption("came");
    await expect(select).toHaveValue("came");
    expect(server.calls).toContain(`attendance ${membership(4)} came`);
  });
});

test.describe("Not paid yet, on the group sheet", () => {
  test("lists each member's unpaid games and marks one as paid", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await page.goto(`/games?view=list&sheet=group:${GROUP_ID}`);
    const group = page.locator('dialog[data-sheet="group"]');
    await expect(group).toHaveAttribute("data-state", "open");
    await expect(group.getByText("75 RON in total")).toBeVisible();
    const unpaid = group.getByRole("list", { name: "Not paid yet" });
    await expect(unpaid).toContainText("Andrei");
    await expect(unpaid).toContainText("50 RON");
    await expectLayoutOk(page, { within: 'dialog[data-sheet="group"]' });

    await unpaid.getByRole("button", { name: "Mark as paid: Andrei, Volleyball 6v6, Thu 3 Dec" }).click();
    await expect(toast(page, "Andrei paid for Volleyball 6v6, Thu 3 Dec")).toBeVisible();
    await expect(group.getByText("50 RON in total")).toBeVisible();
    expect(server.calls).toContain("paid a1000000-6666-4666-8666-666666666666 true");
  });

  test("says when everyone has paid", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    server.unpaid = [];
    await page.goto(`/games?view=list&sheet=group:${GROUP_ID}`);
    await expect(
      page.locator('dialog[data-sheet="group"]').getByText("Nobody has anything to pay."),
    ).toBeVisible();
  });
});

test.describe("A player", () => {
  test("sees only their own share, never the others' attendance", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL, "accepted");
    await openGame(page);
    await expect(sheet(page).getByText("80 RON")).toBeVisible();
    await expect(sheet(page).getByRole("combobox")).toHaveCount(0);
    for (const text of ["Did not come", "Cancelled late", "Who came and who paid"]) {
      await expect(sheet(page).getByText(text)).toHaveCount(0);
    }
    expect(server.calls).not.toContain("cost-split");
  });
});

test.describe("Who came and who paid in Romanian", () => {
  test.use({ locale: "ro-RO" });

  test("shows the list in Romanian", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: { ...ME, language: "ro" } }));
    await openGame(page);
    const select = sheet(page).getByRole("combobox", { name: "Prezența: Andrei" });
    await expect(select.locator("option:checked")).toHaveText("A venit");
    await expectLayoutOk(page, { within: SHEET });
  });
});
