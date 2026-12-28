import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * The organiser sheet (COURTAL-73, screenshot 16-organiser). The tests play the backend with page.route and
 * keep the game's players and requests, so accepting, declining, removing, editing and cancelling change
 * what the next answer says. The time is fixed at Thursday 10 December 2026, 15:00 in Cluj; the game is
 * your Football 6v6 at Făget on Saturday 12 December at 19:00.
 */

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

const GAME_ID = "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a";
const ANDREI_ID = "aaaa1111-1111-4111-8111-111111111111";
const SORIN_ID = "bbbb1111-1111-4111-8111-111111111111";

type Member = {
  membershipId: string;
  userId: string | null;
  firstName: string;
  /** Their level in the game's sport from its survey; none shows as "Unleveled" (decision D7). */
  level?: number;
  levelId: string | null;
  positionId: string | null;
  organiser?: boolean;
  guest?: boolean;
  /** Left after the late time (COURTAL-192): listed for the organiser, holding no spot. */
  leftLate?: boolean;
  /** The position they prefer in the sport (COURTAL-194), shown on their request. */
  preferred?: string;
};

const member = (n: number, changes: Omit<Member, "membershipId">): Member => ({
  membershipId: `0000000${n}-2222-4222-8222-222222222222`,
  ...changes,
});

type Server = {
  players: Member[];
  requests: (Member & { positionFull?: boolean })[];
  status: "scheduled" | "cancelled";
  levelId: string;
  openToEveryone: boolean;
  positionsEnabled: boolean;
  /** What the next accept answers instead of doing it: a problem type. */
  refuse?: string;
  acted: string[];
  cancelled: number;
  saved: unknown[];
  /** Split the cost (COURTAL-94): what is saved, and every call that changed it. */
  cost: {
    priceRon: number | null;
    method: "revolut" | "transfer" | "cash" | null;
    paymentDetails: string | null;
    requestsSentAt: string | null;
    paid: Record<string, boolean>;
    /** What else the split says about a player, by first name. */
    more?: Record<string, object>;
    calls: string[];
  };
};

function fresh(): Server {
  return {
    players: [
      member(1, { userId: ME_ID, firstName: "Iarina", levelId: "int", positionId: "gk", organiser: true }),
      member(2, { userId: null, firstName: "Vlad", levelId: null, positionId: "def", guest: true }),
      member(3, { userId: null, firstName: "Mara", levelId: null, positionId: "fwd", guest: true }),
    ],
    requests: [
      member(4, {
        userId: ANDREI_ID,
        firstName: "Andrei",
        level: 3.9,
        levelId: "int",
        positionId: "gk",
        preferred: "gk",
      }),
      member(5, { userId: SORIN_ID, firstName: "Sorin", levelId: "beg", positionId: "def" }),
    ],
    status: "scheduled",
    levelId: "int",
    openToEveryone: false,
    positionsEnabled: true,
    acted: [],
    cancelled: 0,
    saved: [],
    cost: { priceRon: null, method: null, paymentDetails: null, requestsSentAt: null, paid: {}, calls: [] },
  };
}

/** The cost split as the API answers it: everyone but the organiser pays a share. */
const costSplit = (server: Server) => {
  const { priceRon, method, paymentDetails, requestsSentAt, paid } = server.cost;
  const filledSpots = server.players.length;
  return {
    priceRon,
    method,
    paymentDetails,
    filledSpots,
    shareRon: priceRon === null ? null : Math.ceil(priceRon / filledSpots),
    requestsSentAt,
    players: server.players
      .filter((p) => !p.organiser)
      .map((p) => ({
        membershipId: p.membershipId,
        userId: p.userId,
        firstName: p.firstName,
        paid: paid[p.membershipId] ?? false,
        requested: requestsSentAt !== null && p.userId !== null,
        inSplit: true,
        ...server.cost.more?.[p.firstName],
      })),
  };
};

const summary = (m: Member) => ({
  membershipId: m.membershipId,
  userId: m.userId,
  firstName: m.firstName,
  initial: m.firstName.charAt(0),
  level: m.level ?? null,
  levelId: m.levelId,
  gamesPlayed: 12,
  positionId: m.positionId,
  organiser: m.organiser ?? false,
  guest: m.guest ?? false,
  leftLate: m.leftLate ?? false,
  preferredPositionId: m.preferred ?? null,
});

const POSITIONS = [
  ["gk", 2],
  ["def", 4],
  ["mid", 4],
  ["fwd", 2],
] as const;

const core = (server: Server) => ({
  id: GAME_ID,
  code: "7KQ2WD",
  status: server.status,
  title: "Football 6v6",
  sportId: "football",
  formatId: "6v6",
  positionsEnabled: server.positionsEnabled,
  levelId: server.levelId,
  venue: { id: "faget", name: "Făget Sport Arena" },
  court: "have",
  startsAt: "2026-12-12T17:00:00Z",
  endsAt: "2026-12-12T18:30:00Z",
  lengthMinutes: 90,
  spotsOpen: 12 - server.players.length,
});

/** The game sheet's answer for the organiser. */
const detail = (server: Server) => ({
  ...core(server),
  openPositions: POSITIONS.map(([positionId, total]) => ({
    positionId,
    open: total - server.players.filter((p) => p.positionId === positionId).length,
  })),
  organiser: summary(server.players[0]),
  players: server.players.map(summary),
  myStatus: "organiser",
  openToEveryone: server.openToEveryone,
  requests: server.requests.map((r) => ({
    membershipId: r.membershipId,
    player: { ...summary(r), membershipId: null },
    positionId: r.positionId,
    requestedAt: "2026-12-10T09:00:00Z",
    source: "public_list",
    positionFull: r.positionFull ?? false,
  })),
});

/** The game as the Organise form and the Share sheet read it. */
const game = (server: Server) => ({
  ...core(server),
  inviteLink: "https://courtal.ro/g/7KQ2WD",
  cityId: "cluj",
  candidateDays: [],
  timeWindowIds: [],
  repeat: "once",
  openToEveryone: server.openToEveryone,
  publicPositionIds: [],
  linkJoin: "instant",
  roster: POSITIONS.map(([positionId, total]) => {
    const players = server.players.filter((p) => p.positionId === positionId);
    return {
      positionId,
      total,
      filled: players.length,
      players: players.map((p) => ({
        userId: p.userId,
        firstName: p.firstName,
        initial: p.firstName.charAt(0),
        organiser: p.organiser ?? false,
        guest: p.guest ?? false,
        joined: !p.guest && !p.organiser,
      })),
    };
  }),
  createdAt: "2026-12-08T10:00:00Z",
});

const problem = (type: string, status = 409) => ({
  status,
  contentType: "application/problem+json",
  body: JSON.stringify({ type: `https://courtal.app/problems/${type}`, title: type, status }),
});

async function setUp(page: Page, baseURL: string | undefined, changes: Partial<Server> = {}) {
  const server: Server = { ...fresh(), ...changes };
  await page.context().addCookies([{ name: "courtal_session", value: "e2e", url: baseURL! }]);
  await page.clock.setFixedTime(new Date("2026-12-10T13:00:00Z"));
  await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: ME }));
  await page.route("**/api/v1/auth/csrf", (route: Route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/open-games?*", (route: Route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route("**/api/v1/chats?*", (route: Route) =>
    route.fulfill({ json: { items: [], nextCursor: null, unreadCount: 0 } }),
  );
  await page.route("**/api/v1/me/played-with", (route: Route) => route.fulfill({ json: [] }));
  await page.route("**/api/v1/me/games?*", (route: Route) => {
    const role = new URL(route.request().url()).searchParams.get("role");
    const items =
      role === "organised" &&
      (server.status === "scheduled" || Object.values(server.cost.paid).includes(true))
        ? [
            {
              id: GAME_ID,
              title: "Football 6v6",
              sportId: "football",
              venue: { id: "faget", name: "Făget Sport Arena" },
              startsAt: "2026-12-12T17:00:00Z",
              status: server.status,
              myStatus: "organiser",
              organiserFirstName: "Iarina",
              filled: server.players.length,
              total: 12,
              waitingRequests: server.requests.length,
            },
          ]
        : [];
    return route.fulfill({ json: { items, nextCursor: null } });
  });
  await page.route(`**/api/v1/games/${GAME_ID}`, (route: Route) => {
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON() as { levelId: string; openToEveryone: boolean };
      server.saved.push(body);
      server.levelId = body.levelId;
      server.openToEveryone = body.openToEveryone;
    }
    return route.fulfill({ json: game(server) });
  });
  await page.route(`**/api/v1/games/${GAME_ID}/detail`, (route: Route) =>
    route.fulfill({ json: detail(server) }),
  );
  await page.route(`**/api/v1/games/${GAME_ID}/invite-message?*`, (route: Route) =>
    route.fulfill({ json: { language: "ro", text: "Salut", link: "https://courtal.ro/g/7KQ2WD" } }),
  );
  await page.route(`**/api/v1/games/${GAME_ID}/members/*/*`, (route: Route) => {
    const [membershipId, action] = new URL(route.request().url()).pathname.split("/").slice(-2);
    server.acted.push(`${action} ${membershipId}`);
    if (server.refuse) {
      const refused = server.refuse;
      server.refuse = undefined;
      // The position filled up in the meantime: the request stays, without Accept.
      server.requests =
        refused === "member-not-found"
          ? server.requests.filter((r) => r.membershipId !== membershipId)
          : server.requests.map((r) => (r.membershipId === membershipId ? { ...r, positionFull: true } : r));
      return route.fulfill(problem(refused));
    }
    const request = server.requests.find((r) => r.membershipId === membershipId);
    if (action === "accept" && request) server.players.push(request);
    if (action === "remove") server.players = server.players.filter((p) => p.membershipId !== membershipId);
    server.requests = server.requests.filter((r) => r.membershipId !== membershipId);
    return route.fulfill({ json: detail(server) });
  });
  await page.route(`**/api/v1/games/${GAME_ID}/cancel`, (route: Route) => {
    server.cancelled += 1;
    server.status = "cancelled";
    return route.fulfill({ json: game(server) });
  });
  await page.route(`**/api/v1/games/${GAME_ID}/cost-split`, (route: Route) => {
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON() as Pick<
        Server["cost"],
        "priceRon" | "method" | "paymentDetails"
      >;
      server.cost = { ...server.cost, ...body };
      server.cost.calls.push(`save ${body.priceRon} ${body.method} ${body.paymentDetails}`);
    }
    return route.fulfill({ json: costSplit(server) });
  });
  await page.route(`**/api/v1/games/${GAME_ID}/cost-split/players/*`, (route: Route) => {
    const membershipId = new URL(route.request().url()).pathname.split("/").pop()!;
    const { paid } = route.request().postDataJSON() as { paid: boolean };
    server.cost.paid[membershipId] = paid;
    server.cost.calls.push(`${paid ? "paid" : "not paid"} ${membershipId}`);
    return route.fulfill({ json: costSplit(server) });
  });
  await page.route(`**/api/v1/games/${GAME_ID}/payment-requests`, (route: Route) => {
    if (server.cost.priceRon === null) return route.fulfill(problem("price-not-set"));
    server.cost.requestsSentAt = "2026-12-10T13:00:00Z";
    server.cost.calls.push("requests");
    return route.fulfill({ json: costSplit(server) });
  });
  await page.route(`**/api/v1/games/${GAME_ID}/payment-reminders`, (route: Route) => {
    server.cost.calls.push("reminder");
    return route.fulfill({ json: costSplit(server) });
  });
  await page.route("**/api/v1/players/*?*", (route: Route) =>
    route.fulfill({
      json: {
        userId: ANDREI_ID,
        sportId: "football",
        firstName: "Andrei",
        initial: "A",
        levelId: "int",
        gamesPlayed: 12,
        preferredPositionId: "gk",
      },
    }),
  );
  return server;
}

const SHEET = 'dialog[data-sheet="game"]';
const sheet = (page: Page) => page.locator(SHEET);
const editSheet = (page: Page) => page.locator('dialog[data-sheet="edit"]');
const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });
const requests = (page: Page) => sheet(page).getByRole("list", { name: "Want to join" });
const players = (page: Page) => sheet(page).getByRole("list", { name: "Players" });
const info = (page: Page, label: string) => sheet(page).locator("dt", { hasText: label }).locator("+ dd");

/** Opens the Games tab with the organiser sheet over it. */
async function openSheet(page: Page) {
  await page.goto(`/games?view=list&sheet=game:${GAME_ID}`);
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
  await expect(sheet(page).getByText("Organised by you")).toBeVisible();
}

test.describe("Organiser sheet", () => {
  test("shows your game as in the screenshot", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openSheet(page);
    const s = sheet(page);

    await expect(s.getByRole("heading", { name: "Football 6v6" })).toBeAttached();
    await expect(s.getByText("Făget Sport Arena", { exact: true })).toBeVisible();
    for (const [label, value] of [
      ["When", "Sat 12 Dec, 19:00-20:30"],
      ["Format", "Football 6v6"],
      ["Level", "Intermediate"],
      ["Players", "3 of 12"],
    ]) {
      await expect(info(page, label)).toHaveText(value);
    }
    await expect(s.getByRole("link", { name: "Open in Google Maps" })).toBeVisible();
    await expect(s.getByRole("button", { name: "Group chat" })).toBeVisible();
    await expect(s.getByText("Private", { exact: true })).toBeVisible();

    await expect(requests(page).getByRole("listitem")).toHaveCount(2);
    await expect(requests(page).getByRole("listitem").nth(0)).toContainText("AndreiGoalkeeper, level 3.9");
    await expect(requests(page).getByRole("listitem").nth(1)).toContainText("SorinDefender, unleveled");
    await expect(s.getByRole("button", { name: "Decline Andrei" })).toHaveText("Decline");
    await expect(s.getByRole("button", { name: "Accept Andrei" })).toHaveText("Accept");
    // Next to each other, also on a narrow phone (COURTAL-386).
    if (test.info().project.name !== "text-zoom-200") {
      // Both at the same moment: the sheet may still be sliding in.
      const tops = await s
        .getByRole("button", { name: /^(Accept|Decline) Andrei$/ })
        .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().top));
      expect(tops).toHaveLength(2);
      expect(tops[0]).toBe(tops[1]);
    }

    await expect(players(page).getByRole("listitem")).toHaveCount(3);
    await expect(players(page).getByRole("listitem").nth(0)).toContainText("You, organiserGoalkeeper");
    await expect(
      players(page)
        .getByRole("listitem")
        .nth(0)
        .getByRole("button", { name: /Remove/ }),
    ).toHaveCount(0);
    await expect(players(page).getByRole("listitem").nth(1)).toContainText("VladDefender");
    await expect(s.getByRole("button", { name: "Remove Vlad" })).toBeVisible();
    await expect(s.getByRole("button", { name: "Remove Mara" })).toBeVisible();

    await expect(s.getByRole("button", { name: "Cancel game" })).toBeVisible();
    await expect(s.getByRole("button", { name: "Share invite" })).toBeVisible();
    await expect(s.getByRole("button", { name: "Edit game" })).toBeVisible();
    // The player's own parts of the sheet are not there.
    await expect(s.getByText("Pick your position")).toHaveCount(0);
    await expect(s.getByText("Spots open")).toHaveCount(0);

    await expectLayoutOk(page, { within: SHEET });
    const results = await new AxeBuilder({ page }).include(SHEET).analyze();
    expect(results.violations).toEqual([]);
  });

  test("adds your own game to the calendar", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await page.route(`**/api/v1/games/${GAME_ID}/calendar.ics`, (route: Route) =>
      route.fulfill({
        contentType: "text/calendar",
        headers: { "Content-Disposition": 'attachment; filename="courtal.ics"' },
        body: "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n",
      }),
    );
    await openSheet(page);
    const download = page.waitForEvent("download");
    await sheet(page).getByRole("link", { name: "Add to calendar" }).click();
    expect((await download).url()).toContain(`/api/v1/games/${GAME_ID}/calendar.ics`);
  });

  test("says Open to everyone for a game strangers can ask to join", async ({ page, baseURL }) => {
    await setUp(page, baseURL, { openToEveryone: true });
    await openSheet(page);
    await expect(sheet(page).getByText("Open to everyone", { exact: true })).toBeVisible();
    await expectLayoutOk(page, { within: SHEET });
  });

  test("accepts a request: the player moves to Players and the count goes up", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openSheet(page);
    await sheet(page).getByRole("button", { name: "Accept Andrei" }).click();

    await expect(toast(page, "Andrei is in")).toBeVisible();
    await expect(requests(page).getByRole("listitem")).toHaveCount(1);
    await expect(requests(page)).not.toContainText("Andrei");
    await expect(players(page).getByRole("listitem")).toHaveCount(4);
    await expect(players(page).getByRole("listitem").nth(3)).toContainText("AndreiGoalkeeper");
    await expect(info(page, "Players")).toHaveText("4 of 12");
    expect(server.acted).toEqual([`accept ${server.players[3].membershipId}`]);
  });

  test("declines a request, and leaves out Want to join once there are none", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openSheet(page);
    await sheet(page).getByRole("button", { name: "Decline Andrei" }).click();
    await expect(toast(page, "Andrei gets a message")).toBeVisible();
    await expect(requests(page).getByRole("listitem")).toHaveCount(1);
    await expect(players(page).getByRole("listitem")).toHaveCount(3);

    await sheet(page).getByRole("button", { name: "Decline Sorin" }).click();
    await expect(toast(page, "Sorin gets a message")).toBeVisible();
    await expect(sheet(page).getByText("Want to join")).toHaveCount(0);
    expect(server.acted.map((a) => a.split(" ")[0])).toEqual(["decline", "decline"]);
  });

  test("offers no Accept for a position that is full", async ({ page, baseURL }) => {
    const server = fresh();
    server.requests[0].positionFull = true;
    await setUp(page, baseURL, server);
    await openSheet(page);
    await expect(requests(page).getByRole("listitem").nth(0)).toContainText("AndreiNo spot left");
    await expect(sheet(page).getByRole("button", { name: "Accept Andrei" })).toHaveCount(0);
    await expect(sheet(page).getByRole("button", { name: "Decline Andrei" })).toBeVisible();
    await expect(sheet(page).getByRole("button", { name: "Accept Sorin" })).toBeVisible();
  });

  test("says so when the position filled up before the accept arrived", async ({ page, baseURL }) => {
    await setUp(page, baseURL, { refuse: "position-full" });
    await openSheet(page);
    await sheet(page).getByRole("button", { name: "Accept Andrei" }).click();
    await expect(toast(page, "There is no spot left for Andrei.")).toBeVisible();
    // The sheet shows the request as it is now.
    await expect(sheet(page).getByRole("button", { name: "Accept Andrei" })).toHaveCount(0);
    await expect(requests(page).getByRole("listitem").nth(0)).toContainText("No spot left");
    await expect(players(page).getByRole("listitem")).toHaveCount(3);
  });

  test("says so when the player took the request back before the accept arrived (COURTAL-396)", async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL, { refuse: "member-not-found" });
    await openSheet(page);
    await sheet(page).getByRole("button", { name: "Accept Andrei" }).click();
    await expect(toast(page, "Andrei took the request back.")).toBeVisible();
    await expect(sheet(page).getByRole("button", { name: "Accept Andrei" })).toHaveCount(0);
    await expect(players(page).getByRole("listitem")).toHaveCount(3);
  });

  test("says what a player has paid before removing them (COURTAL-402)", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    server.cost = {
      ...server.cost,
      priceRon: 90,
      method: "cash",
      paid: { [server.players[1].membershipId]: true },
    };
    await openSheet(page);
    await sheet(page).getByRole("button", { name: "Remove Vlad" }).click();
    const vlad = page.getByRole("alertdialog", { name: "Remove Vlad?" });
    await expect(vlad).toContainText("Vlad has paid 30 RON. Give the money back outside Courtal.");
    await vlad.getByRole("button", { name: "Cancel" }).click();

    await sheet(page).getByRole("button", { name: "Remove Mara" }).click();
    const mara = page.getByRole("alertdialog", { name: "Remove Mara?" });
    await expect(mara).toContainText("Mara gets a message and the spot opens up.");
    await expect(mara).not.toContainText("has paid");
  });

  test("asks before removing a player", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openSheet(page);
    await sheet(page).getByRole("button", { name: "Remove Vlad" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Remove Vlad?" });
    await expect(confirm).toContainText("Vlad gets a message and the spot opens up.");
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toBeHidden();
    expect(server.acted).toEqual([]);
    await expect(players(page).getByRole("listitem")).toHaveCount(3);

    await sheet(page).getByRole("button", { name: "Remove Vlad" }).click();
    await confirm.getByRole("button", { name: "Remove" }).click();
    await expect(toast(page, "Vlad removed")).toBeVisible();
    await expect(players(page).getByRole("listitem")).toHaveCount(2);
    await expect(players(page)).not.toContainText("Vlad");
    await expect(info(page, "Players")).toHaveText("2 of 12");
    expect(server.acted).toEqual(["remove 00000002-2222-4222-8222-222222222222"]);
  });

  test("opens a requester's profile, and your own row goes to your Profile", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openSheet(page);
    await requests(page)
      .getByRole("button", { name: /^Andrei/ })
      .click();
    const profile = page.locator('dialog[data-sheet="player"]');
    await expect(profile).toHaveAttribute("data-state", "open");
    await expect(profile.getByText("Usually plays goalkeeper")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(profile).toBeHidden();

    // A friend added by name has no profile to open.
    await expect(players(page).getByRole("button", { name: /^Vlad/ })).toHaveCount(0);
    await players(page)
      .getByRole("button", { name: /^You, organiser/ })
      .click();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(sheet(page)).toBeHidden();
  });

  test("shows a request that arrives while the sheet is open", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL, { requests: [] });
    await openSheet(page);
    await expect(sheet(page).getByText("Want to join")).toHaveCount(0);

    server.requests = fresh().requests.slice(0, 1);
    // Coming back to the page asks again, as the timer does every few seconds.
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(requests(page).getByRole("listitem")).toHaveCount(1);
    await expect(sheet(page).getByRole("button", { name: "Accept Andrei" })).toBeVisible();
  });

  test("cancels the game after asking, and takes it off the Games tab", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openSheet(page);
    const card = page.getByRole("button", { name: /^Football 6v6/ });
    await expect(card).toHaveCount(1);

    await sheet(page).getByRole("button", { name: "Cancel game" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Cancel this game?" });
    await expect(confirm).toContainText("Everyone who joined gets a message.");
    await confirm.getByRole("button", { name: "Keep it" }).click();
    await expect(confirm).toBeHidden();
    expect(server.cancelled).toBe(0);

    await sheet(page).getByRole("button", { name: "Cancel game" }).click();
    await confirm.getByRole("button", { name: "Cancel game" }).click();
    await expect(toast(page, "Game cancelled. Your players get a message.")).toBeVisible();
    await expect(sheet(page)).toBeHidden();
    await expect(card).toHaveCount(0);
    expect(server.cancelled).toBe(1);
  });

  test("says who has paid before cancelling, and keeps the list until the money is given back", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    const vlad = server.players.find((p) => p.firstName === "Vlad")!.membershipId;
    server.cost = { ...server.cost, priceRon: 200, paid: { [vlad]: true }, more: { Vlad: { paidRon: 67 } } };
    await openSheet(page);
    await sheet(page).getByRole("button", { name: "Cancel game" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Cancel this game?" });
    await expect(confirm).toContainText("Already paid: Vlad 67 RON. Give the money back outside Courtal.");
    await expectLayoutOk(page, { within: '[role="alertdialog"]' });
    await confirm.getByRole("button", { name: "Cancel game" }).click();
    await expect(sheet(page)).toBeHidden();

    const section = page.getByRole("region", { name: "Money to give back" });
    const card = section.getByRole("button", { name: /^Football 6v6.*Cancelled/ });
    await card.click();
    const money = sheet(page).getByRole("group", { name: "Money to give back" });
    await expect(money).toContainText("Paid 67 RON");
    await expectLayoutOk(page, { within: SHEET });
    await money.getByRole("button", { name: "Vlad, I gave the money back" }).click();
    await expect(money).toHaveCount(0);
    await expect(section).toHaveCount(0);
    expect(server.cost.calls.at(-1)).toBe(`not paid ${vlad}`);
  });

  test("opens the group chat and the Share sheet on top", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openSheet(page);
    await sheet(page).getByRole("button", { name: "Group chat" }).click();
    const chat = page.locator('dialog[data-sheet="chat"]');
    await expect(chat).toHaveAttribute("data-state", "open");
    await expect(page).toHaveURL(new RegExp(`game(:|%3A)${GAME_ID}.*chat(:|%3A)${GAME_ID}`));
    await page.keyboard.press("Escape");
    await expect(chat).toHaveCount(0);

    await sheet(page).getByRole("button", { name: "Share invite" }).click();
    const share = page.locator('dialog[data-sheet="share"]');
    await expect(share).toHaveAttribute("data-state", "open");
    await expect(share.getByText("courtal.ro/g/7KQ2WD")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(share).toHaveCount(0);
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
  });

  test("shows what helps you decide on each request (COURTAL-194)", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openSheet(page);
    const andrei = requests(page).getByRole("listitem").filter({ hasText: "Andrei" });
    await expect(andrei).toContainText("Goalkeeper, level 3.9");
    await expect(andrei).toContainText("Intermediate, from the survey");
    await expect(andrei).toContainText("12 games played");
    await expect(andrei).toContainText("Usually plays goalkeeper");
    const sorin = requests(page).getByRole("listitem").filter({ hasText: "Sorin" });
    await expect(sorin).toContainText("Defender, unleveled");
    await expect(sorin).not.toContainText("from the survey");
    // Never a middle dot between the facts.
    await expect(requests(page)).not.toContainText("\u00b7");
    await requests(page).scrollIntoViewIfNeeded();
    await expectLayoutOk(page, { within: 'dialog[data-sheet="game"]' });
  });

  test("marks a player who left late, with no Remove (COURTAL-192)", async ({ page, baseURL }) => {
    const roster = fresh().players;
    roster.push(
      member(6, { userId: SORIN_ID, firstName: "Sorin", levelId: "int", positionId: null, leftLate: true }),
    );
    await setUp(page, baseURL, { players: roster });
    await openSheet(page);
    const sorin = players(page).getByRole("listitem").filter({ hasText: "Sorin" });
    await expect(sorin).toContainText("Left late");
    await expect(sorin.getByRole("button", { name: "Remove Sorin" })).toHaveCount(0);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="game"]' });
  });

  test("changes when cancelling is late in Edit game (COURTAL-192)", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await page.route(`**/api/v1/games/${GAME_ID}`, (route: Route) =>
      route.request().method() === "PUT"
        ? route.fallback()
        : route.fulfill({ json: { ...game(server), lateCancelHours: 6 } }),
    );
    await openSheet(page);
    await sheet(page).getByRole("button", { name: "Edit game" }).click();
    const late = editSheet(page).getByRole("group", { name: "Cancelling is late" });
    await expect(late.getByRole("button", { name: "6 h before" })).toHaveAttribute("aria-pressed", "true");
    await late.getByRole("button", { name: "12 h before" }).click();
    await editSheet(page).getByRole("button", { name: "Save changes" }).click();
    await expect(toast(page, "Game updated")).toBeVisible();
    expect(server.saved[0]).toMatchObject({ lateCancelHours: 12 });
  });

  test("a game changed on another device meanwhile is shown again, with what was typed here (COURTAL-401)", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    let changed = false;
    const sent: { basedOn?: string; notes?: string | null; startTime?: string }[] = [];
    await page.route(`**/api/v1/games/${GAME_ID}`, (route: Route) => {
      if (route.request().method() !== "PUT") {
        const now = game(server);
        return route.fulfill({
          json: changed
            ? { ...now, startsAt: "2026-12-12T18:00:00Z", endsAt: "2026-12-12T20:00:00Z", revision: "second" }
            : { ...now, revision: "first" },
        });
      }
      sent.push(route.request().postDataJSON());
      if (sent.length > 1) return route.fallback();
      changed = true;
      return route.fulfill({
        status: 409,
        contentType: "application/problem+json",
        json: { type: "https://courtal.app/problems/game-changed", title: "Changed", status: 409 },
      });
    });
    await openSheet(page);
    await sheet(page).getByRole("button", { name: "Edit game" }).click();
    const notes = editSheet(page).getByRole("textbox", { name: "Notes for players" });
    await notes.fill("Bring a light shirt.");
    await editSheet(page).getByRole("button", { name: "Save changes" }).click();
    await expect(toast(page, "The game was changed meanwhile. Check it, then save again.")).toBeVisible();
    await expect(notes).toHaveValue("Bring a light shirt.");
    await editSheet(page).getByRole("button", { name: "Save changes" }).click();
    await expect(toast(page, "Game updated")).toBeVisible();
    expect(sent.map((s) => s.basedOn)).toEqual(["first", "second"]);
    expect(sent[1].startTime).not.toBe(sent[0].startTime);
    expect(sent[1].notes).toBe("Bring a light shirt.");
  });

  test("edits the game in the Organise form, filled in from the game", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openSheet(page);
    await sheet(page).getByRole("button", { name: "Edit game" }).click();
    const e = editSheet(page);
    await expect(e).toHaveAttribute("data-state", "open");
    await expect(e.getByRole("heading", { name: "Edit game" })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`game(:|%3A)${GAME_ID}.*edit(:|%3A)${GAME_ID}`));

    // The form holds the game: sport, format, level, players, venue, day and time.
    await expect(e.getByRole("button", { name: "Football", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(e.getByRole("radio", { name: "Intermediate" })).toBeChecked();
    await expect(e.getByRole("button", { name: "Remove Vlad" })).toBeVisible();
    await expect(e.getByRole("button", { name: "Remove Mara" })).toBeVisible();
    await expect(e.getByRole("combobox", { name: "Venue" })).toHaveValue("Făget Sport Arena");
    // A game that exists is complete: no part of the form waits for another.
    await expect(e.locator('[data-part="locked"]')).toHaveCount(0);
    await expect(e.getByRole("button", { name: "Save changes" })).toBeEnabled();
    await expect(e.getByRole("button", { name: "Create game" })).toHaveCount(0);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="edit"]' });

    await e.getByRole("radio", { name: "Advanced" }).check();
    await e.getByRole("button", { name: "Save changes" }).click();
    await expect(toast(page, "Game updated")).toBeVisible();
    await expect(e).toHaveCount(0);

    expect(server.saved).toHaveLength(1);
    expect(server.saved[0]).toMatchObject({
      sportId: "football",
      formatId: "6v6",
      positionsEnabled: true,
      levelId: "adv",
      cityId: "cluj",
      venueId: "faget",
      court: "have",
      day: "2026-12-12",
      startTime: "19:00",
      lengthMinutes: 90,
      repeat: "once",
      linkJoin: "instant",
      organiserPositionId: "gk",
      namedPlayers: [
        { positionId: "def", name: "Vlad" },
        { positionId: "fwd", name: "Mara" },
      ],
    });
    // Back on the organiser sheet, which shows the game as it is now.
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
    await expect(info(page, "Level")).toHaveText("Advanced");
  });

  test("leaves a game you were about to create as it was", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openSheet(page);
    await sheet(page).getByRole("button", { name: "Edit game" }).click();
    await expect(editSheet(page).getByRole("button", { name: "Save changes" })).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(editSheet(page)).toHaveCount(0);

    await page.goto("/games?sheet=organise");
    const organise = page.locator('dialog[data-sheet="organise"]');
    await expect(organise.getByRole("heading", { name: "Organise a game" })).toBeVisible();
    await expect(organise.getByRole("button", { name: "Remove Vlad" })).toHaveCount(0);
    await expect(organise.getByRole("combobox", { name: "Venue" })).toHaveValue("");
  });

  test("edits the notes for players, and keeps them when something else changes (COURTAL-214)", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    let notes: string | null = "No slide tackles.";
    await page.route(`**/api/v1/games/${GAME_ID}`, async (route: Route) => {
      if (route.request().method() === "PUT") {
        const body = route.request().postDataJSON() as { notes: string | null };
        server.saved.push(body);
        notes = body.notes;
      } else {
        // Slow, so a form shown before the game is here would lose what is typed into it (COURTAL-336).
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
      return route.fulfill({ json: { ...game(server), notes } });
    });
    await page.route(`**/api/v1/games/${GAME_ID}/detail`, (route: Route) =>
      route.fulfill({ json: { ...detail(server), notes } }),
    );
    await openSheet(page);
    const shown = sheet(page).getByRole("region", { name: "Notes for players" });
    await expect(shown).toContainText("No slide tackles.");
    // Your own notes are not yours to report.
    await expect(shown.getByRole("button")).toHaveCount(0);

    const edit = async (change: (e: ReturnType<typeof editSheet>) => Promise<void>) => {
      await sheet(page).getByRole("button", { name: "Edit game" }).click();
      const e = editSheet(page);
      await expect(e.getByRole("textbox", { name: "Notes for players" })).toHaveValue(notes ?? "");
      await change(e);
      await e.getByRole("button", { name: "Save changes" }).click();
      await expect(e).toHaveCount(0);
    };
    await edit((e) => e.getByRole("radio", { name: "Advanced" }).check());
    expect(server.saved.at(-1)).toMatchObject({ notes: "No slide tackles." });
    await edit((e) => e.getByRole("textbox", { name: "Notes for players" }).fill("We play to 11."));
    await expect(shown).toContainText("We play to 11.");
    await edit((e) => e.getByRole("textbox", { name: "Notes for players" }).fill(""));
    expect(server.saved.at(-1)).toMatchObject({ notes: null });
    await expect(shown).toHaveCount(0);
  });

  test("edits a game someone joined, who keeps their spot (COURTAL-342)", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openSheet(page);
    await sheet(page).getByRole("button", { name: "Accept Andrei" }).click();
    await expect(players(page).getByRole("listitem")).toHaveCount(4);

    await sheet(page).getByRole("button", { name: "Edit game" }).click();
    const e = editSheet(page);
    await expect(e.getByRole("img", { name: "Andrei", exact: true })).toBeVisible();
    await expect(e.getByRole("button", { name: "Remove Andrei" })).toHaveCount(0);
    await expect(e.getByRole("button", { name: "Remove Vlad" })).toBeVisible();
    await expect(e.getByText("People who joined keep their spots.")).toBeVisible();
    await expectLayoutOk(page, { within: 'dialog[data-sheet="edit"]' });

    await e.getByRole("button", { name: "Save changes" }).click();
    await expect(e).toHaveCount(0);
    expect(server.saved).toHaveLength(1);
    // Only the friends the organiser added are sent; the server keeps the others.
    expect(server.saved[0]).toMatchObject({
      namedPlayers: [
        { positionId: "def", name: "Vlad" },
        { positionId: "fwd", name: "Mara" },
      ],
    });
  });

  test("only reads a game that was cancelled", async ({ page, baseURL }) => {
    await setUp(page, baseURL, { status: "cancelled" });
    await page.goto(`/games?sheet=game:${GAME_ID}`);
    const s = sheet(page);
    await expect(s.getByText("This game was cancelled.")).toBeVisible();
    await expect(players(page).getByRole("listitem")).toHaveCount(3);
    for (const name of ["Remove Vlad", "Accept Andrei", "Cancel game", "Share invite", "Edit game"]) {
      await expect(s.getByRole("button", { name })).toHaveCount(0);
    }
  });

  test("works with the keyboard", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openSheet(page);
    await sheet(page).getByRole("button", { name: "Accept Sorin" }).focus();
    await page.keyboard.press("Enter");
    await expect(toast(page, "Sorin is in")).toBeVisible();

    await sheet(page).getByRole("button", { name: "Remove Mara" }).focus();
    await page.keyboard.press("Enter");
    const confirm = page.getByRole("alertdialog", { name: "Remove Mara?" });
    await expect(confirm).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(confirm).toBeHidden();
    await expect(sheet(page).getByRole("button", { name: "Remove Mara" })).toBeFocused();
    expect(server.acted).toHaveLength(1);
  });
});

test.describe("Organiser sheet in Romanian", () => {
  test.use({ locale: "ro-RO" });

  test("shows the sheet and its questions in Romanian", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: { ...ME, language: "ro" } }));
    await page.goto(`/ro/games?view=list&sheet=game:${GAME_ID}`);
    const s = sheet(page);
    await expect(s.getByText("Organizat de tine")).toBeVisible();
    await expect(info(page, "Jucători")).toHaveText("3 din 12");
    await expect(s.getByText("Privat", { exact: true })).toBeVisible();
    await expect(s.getByRole("list", { name: "Vor să intre" }).getByRole("listitem").nth(0)).toContainText(
      "AndreiPortar, nivel 3,9",
    );
    await expect(s.getByRole("list", { name: "Jucători" }).getByRole("listitem").nth(0)).toContainText(
      "Tu, organizator",
    );
    await expect(s.getByRole("button", { name: "Trimite invitația" })).toBeVisible();
    await expect(s.getByRole("button", { name: "Editează meciul" })).toBeVisible();
    await expectLayoutOk(page, { within: SHEET });

    await s.getByRole("button", { name: "Acceptă cererea lui Andrei" }).click();
    await expect(toast(page, "Andrei e în joc")).toBeVisible();

    await s.getByRole("button", { name: "Anulează meciul" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Anulezi acest meci?" });
    await expect(confirm).toContainText("Toți cei care au intrat primesc un mesaj.");
    await confirm.getByRole("button", { name: "Păstrează-l" }).click();
    await expect(confirm).toBeHidden();
  });
});

test.describe("Split the cost (COURTAL-94)", () => {
  const cost = (page: Page) => sheet(page).getByRole("group", { name: "Split the cost" });
  const price = (page: Page) => cost(page).getByRole("textbox", { name: "Court price" });

  test("sets the price, works out each share and sends the requests", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    // Vlad has no account, so only Mara can be asked.
    server.cost.more = { Mara: { userId: ANDREI_ID } };
    await openSheet(page);
    await expect(cost(page)).toContainText("Each of 3 players pays");
    await expect(cost(page)).toContainText("0 RON");
    await expect(cost(page).getByRole("radio", { name: "Revolut" })).toBeChecked();
    await expect(cost(page).getByRole("button", { name: "Vlad, not paid" })).toHaveText("Not paid");
    await expect(cost(page).getByRole("button", { name: "Mara, not paid" })).toBeVisible();
    // The organiser pays a share but is not on the list.
    await expect(cost(page).getByRole("listitem")).toHaveCount(2);

    // Sending with no price says what is missing.
    await cost(page).getByRole("button", { name: "Send payment requests" }).click();
    await expect(toast(page, "Set the court price first.")).toBeVisible();
    expect(server.cost.calls).toEqual([]);

    await price(page).fill("200");
    await expect(cost(page)).toContainText("67 RON");
    await price(page).press("Enter");
    await expect.poll(() => server.cost.calls).toEqual(["save 200 revolut null"]);

    await cost(page).getByRole("textbox", { name: "Your Revolut link" }).fill("https://revolut.me/iarina");
    await cost(page).getByRole("button", { name: "Send payment requests" }).click();
    await expect(toast(page, "Requests sent, Revolut")).toBeVisible();
    // What was typed last is saved before the requests go.
    expect(server.cost.calls).toEqual([
      "save 200 revolut null",
      "save 200 revolut https://revolut.me/iarina",
      "requests",
    ]);

    await cost(page).getByRole("button", { name: "Send a reminder" }).click();
    await expect(toast(page, "Reminder sent to who has not paid")).toBeVisible();
    expect(server.cost.calls.at(-1)).toBe("reminder");
    await cost(page).getByRole("button", { name: "Mara, not paid" }).click();
    await expect(cost(page).getByRole("button", { name: "Mara, paid" })).toBeVisible();
    const calls = server.cost.calls.length;
    await cost(page).getByRole("button", { name: "Send a reminder" }).click();
    await expect(toast(page, "Nobody with an account still has to pay.")).toBeVisible();
    expect(server.cost.calls).toHaveLength(calls);

    await expectLayoutOk(page, { within: SHEET });
    const results = await new AxeBuilder({ page }).include(SHEET).analyze();
    expect(results.violations).toEqual([]);
  });

  test("a price with a comma stays that price, and a corrected one reaches the players (COURTAL-381)", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    server.cost = { ...server.cost, method: "cash", requestsSentAt: "2026-12-10T12:00:00Z" };
    await openSheet(page);
    await price(page).fill("85,50");
    await expect(cost(page)).toContainText("29 RON");
    await price(page).press("Enter");
    await expect(price(page)).toHaveValue("86");
    await expect(toast(page, "Whoever has not paid now sees the new amount.")).toBeVisible();
    expect(server.cost.calls).toEqual(["save 86 cash null"]);
  });

  test("a game without a time shows when the players can play (COURTAL-382)", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    const saturday = { day: "2026-12-12", timeWindowId: "evening" };
    const later = () => {
      const game = detail(server);
      const [first, ...others] = game.requests;
      return {
        ...game,
        court: "find_later",
        startsAt: null,
        endsAt: null,
        requests: [{ ...first, availableTimes: [saturday] }, ...others],
        playersWithTimes: 2,
        playersTimes: [
          { ...saturday, firstNames: ["Vlad", "Mara"] },
          { day: "2026-12-13", timeWindowId: "morning", firstNames: ["Mara"] },
        ],
      };
    };
    await page.route(`**/api/v1/games/${GAME_ID}/detail`, (route: Route) => route.fulfill({ json: later() }));
    await openSheet(page);
    const times = page.locator(SHEET).getByRole("list", { name: "When the players can play" });
    await expect(times.getByRole("listitem")).toHaveText([
      /Sat 12 Dec, evening.*Vlad, Mara.*2 of 2/,
      /Sun 13 Dec, morning.*Mara.*1 of 2/,
    ]);
    await expect(page.locator(SHEET).getByText("Can play: Sat 12 Dec, evening")).toBeVisible();
    await expectLayoutOk(page, { within: SHEET });
    const results = await new AxeBuilder({ page }).include(SHEET).analyze();
    expect(results.violations).toEqual([]);
  });

  test("shows what was paid when the share changed since, until it is settled (COURTAL-395)", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    const [vlad, mara] = ["Vlad", "Mara"].map(
      (name) => server.players.find((p) => p.firstName === name)!.membershipId,
    );
    server.cost.priceRon = 300;
    server.cost.method = "cash";
    server.cost.paid = { [vlad]: true, [mara]: true };
    server.cost.more = {
      Vlad: { inSplit: true, paidRon: 150, differenceRon: 50 },
      Mara: { inSplit: false, left: true, lateLeaver: false, paidRon: 100, differenceRon: 100 },
    };
    await openSheet(page);
    await expect(cost(page)).toContainText("Paid 150 RON, give back 50 RON");
    await expect(cost(page)).toContainText("Paid 100 RON, give back 100 RON");
    await expectLayoutOk(page, { within: 'dialog[data-sheet="game"]' });

    server.cost.more.Vlad = { inSplit: true, paidRon: 100, differenceRon: 0 };
    await cost(page).getByRole("button", { name: "Vlad, the difference is settled" }).click();
    await expect(cost(page).getByText("Paid 150 RON")).toHaveCount(0);
    await cost(page).getByRole("button", { name: "Mara, I gave the money back" }).click();
    await expect.poll(() => server.cost.calls.slice(-2)).toEqual([`paid ${vlad}`, `not paid ${mara}`]);
  });

  test("marks players as paid and not paid", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    server.cost = { ...server.cost, priceRon: 120, method: "cash", requestsSentAt: "2026-12-10T12:00:00Z" };
    await openSheet(page);
    await expect(cost(page)).toContainText("40 RON");
    await expect(cost(page).getByRole("radio", { name: "Cash" })).toBeChecked();
    // Cash needs no link or IBAN.
    await expect(cost(page).getByRole("textbox")).toHaveCount(1);
    await expect(cost(page).getByRole("button", { name: "Send a reminder" })).toBeVisible();

    await cost(page).getByRole("button", { name: "Vlad, not paid" }).click();
    await expect(cost(page).getByRole("button", { name: "Vlad, paid" })).toHaveText("Paid");
    await cost(page).getByRole("button", { name: "Vlad, paid" }).click();
    await expect(cost(page).getByRole("button", { name: "Vlad, not paid" })).toBeVisible();
    expect(server.cost.calls).toEqual([
      `paid ${server.players[1].membershipId}`,
      `not paid ${server.players[1].membershipId}`,
    ]);
  });

  test("saves the method when it is picked, and asks for the IBAN for a transfer", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    server.cost = { ...server.cost, priceRon: 200, method: "revolut" };
    await openSheet(page);
    await cost(page).getByRole("radio", { name: "Transfer" }).click();
    await expect.poll(() => server.cost.calls).toEqual(["save 200 transfer null"]);
    const iban = cost(page).getByRole("textbox", { name: "Your IBAN" });
    await iban.fill("RO49AAAA1B31007593840000");
    await iban.press("Enter");
    await expect.poll(() => server.cost.calls.at(-1)).toBe("save 200 transfer RO49AAAA1B31007593840000");
    await expect(cost(page)).toContainText("Only players you send a request to see it.");
    await expectLayoutOk(page, { within: SHEET });
  });

  test("shares the price again when a player joins", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    server.cost = { ...server.cost, priceRon: 200, method: "revolut" };
    await openSheet(page);
    await expect(cost(page)).toContainText("Each of 3 players pays");
    await expect(cost(page)).toContainText("67 RON");
    await sheet(page).getByRole("button", { name: "Accept Andrei" }).click();
    await expect(cost(page)).toContainText("Each of 4 players pays");
    await expect(cost(page)).toContainText("50 RON");
    await expect(cost(page).getByRole("button", { name: "Andrei, not paid" })).toBeVisible();
  });

  test("leaves the cost split out of a cancelled game", async ({ page, baseURL }) => {
    await setUp(page, baseURL, { status: "cancelled" });
    await page.goto(`/games?view=list&sheet=game:${GAME_ID}`);
    await expect(sheet(page).getByText("Organised by you")).toBeVisible();
    await expect(sheet(page).getByText("Split the cost")).toHaveCount(0);
  });

  test("works with the keyboard", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openSheet(page);
    await price(page).focus();
    await page.keyboard.type("150");
    await page.keyboard.press("Tab");
    await expect.poll(() => server.cost.calls).toEqual(["save 150 revolut null"]);
    // Tab reaches the method; the arrow keys change it.
    await expect(cost(page).getByRole("radio", { name: "Revolut" })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(cost(page).getByRole("radio", { name: "Cash" })).toBeChecked();
    await expect.poll(() => server.cost.calls.at(-1)).toBe("save 150 cash null");
    await page.keyboard.press("Tab");
    await expect(cost(page).getByRole("button", { name: "Vlad, not paid" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(cost(page).getByRole("button", { name: "Vlad, paid" })).toBeVisible();
  });
});

test.describe("Split the cost in Romanian", () => {
  test.use({ locale: "ro-RO" });

  test("shows the cost split in Romanian", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    server.cost = { ...server.cost, priceRon: 200, method: "transfer" };
    await page.goto(`/games?view=list&sheet=game:${GAME_ID}`);
    const cost = sheet(page).getByRole("group", { name: "Împarte costul" });
    await expect(cost).toContainText("Fiecare dintre cei 3 jucători plătește");
    await expect(cost).toContainText("67 RON");
    await expect(cost.getByRole("textbox", { name: "IBAN-ul tău" })).toBeVisible();
    await expect(cost.getByRole("button", { name: "Vlad, neplătit" })).toHaveText("Neplătit");
    await cost.getByRole("button", { name: "Trimite cererile de plată" }).click();
    await expect(toast(page, "Cereri trimise, transfer bancar")).toBeVisible();
    await expectLayoutOk(page, { within: SHEET });
  });
});
