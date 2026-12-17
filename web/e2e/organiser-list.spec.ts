import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * The organiser's list for a game of their group (COURTAL-163, F2 and F4). The tests play the backend with
 * page.route and keep the list, so moving a player and starting a replacement change what the next answer
 * says. The time is fixed at Tuesday 15 December 2026, 19:00 in Cluj; the game is your volleyball with the
 * group on Thursday 17 December at 20:00, whose sign-up closes on Wednesday at 20:00.
 */

const ME_ID = "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63";
const GAME_ID = "5d8e2a4c-6f1b-4c3d-9e7a-1b2c3d4e5f6a";
const GROUP_ID = "6b1f0c2e-8a4d-4f3b-9c7e-2d5a8b1c4e6f";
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

type Reason =
  | "organiser"
  | "priority_group"
  | "sign_up_order"
  | "sat_out_last_time"
  | "cancelled_late_last_time"
  | "moved_by_organiser";

type Entry = { n: number; firstName: string; reason: Reason; signedUpAt?: string | null };

type Server = {
  state: "not_open" | "open" | "decided";
  playing: Entry[];
  reserves: Entry[];
  notAnswered: string[];
  notThisWeek: string[];
  left: { firstName: string; lateCancel: boolean }[];
  /** Free spots no replacement offers yet. */
  open: number;
  replacements: { wave: number; nextWaveAt: string | null; status: "running" | "no_taker" }[];
  moves: string[];
  started: unknown[];
  /** Below the group's minimum at the close (COURTAL-193), and what the organiser answered. */
  belowMinimum: "waiting" | "playing" | null;
  cancelled: number;
};

const membership = (n: number) => `0000000${n}-2222-4222-8222-222222222222`;
const user = (n: number) => `0000000${n}-1111-4111-8111-111111111111`;
const SPOTS = 6;

const ORGANISER: Entry = { n: 1, firstName: "Iarina", reason: "organiser", signedUpAt: null };

function fresh(): Server {
  return {
    state: "open",
    playing: [
      ORGANISER,
      { n: 2, firstName: "Ana", reason: "priority_group" },
      { n: 3, firstName: "Radu", reason: "sign_up_order", signedUpAt: "2026-12-15T16:04:00Z" },
      { n: 4, firstName: "Sorin", reason: "sat_out_last_time" },
      { n: 5, firstName: "Mara", reason: "sign_up_order", signedUpAt: "2026-12-15T16:20:00Z" },
      { n: 6, firstName: "Ioana", reason: "sign_up_order", signedUpAt: "2026-12-15T16:31:00Z" },
    ],
    reserves: [{ n: 7, firstName: "Vlad", reason: "cancelled_late_last_time" }],
    notAnswered: ["Dan", "Elena"],
    notThisWeek: ["Paul"],
    left: [],
    open: 0,
    replacements: [],
    moves: [],
    started: [],
    belowMinimum: null,
    cancelled: 0,
  };
}

const person = (n: number, firstName: string) => ({
  membershipId: membership(n),
  userId: user(n),
  firstName,
  initial: firstName.charAt(0),
  level: 3.8,
  subgroup: n % 2 ? "a" : "b",
});

const entries = (all: Entry[]) =>
  all.map((e, i) => ({
    ...person(e.n, e.firstName),
    positionId: null,
    place: i + 1,
    reason: e.reason,
    signedUpAt: e.signedUpAt === undefined ? "2026-12-15T16:00:00Z" : e.signedUpAt,
  }));

const list = (server: Server) => ({
  gameId: GAME_ID,
  groupId: GROUP_ID,
  rule: "priority_group",
  state: server.state,
  opensAt: "2026-12-15T16:00:00Z",
  closesAt: "2026-12-16T18:00:00Z",
  lateAfter: "2026-12-16T20:00:00Z",
  prioritySubgroup: "a",
  playing: entries(server.playing),
  reserves: entries(server.reserves),
  left: server.left.map((l, i) => ({
    ...person(20 + i, l.firstName),
    positionId: null,
    leftAt: "2026-12-16T21:00:00Z",
    lateCancel: l.lateCancel,
  })),
  notThisWeek: server.notThisWeek.map((name, i) => person(30 + i, name)),
  notAnswered: server.notAnswered.map((name, i) => person(40 + i, name)),
  openPositions: [{ positionId: null, open: server.open }],
  replacements: server.replacements.map((r, i) => ({
    offerId: `0000000${i}-3333-4333-8333-333333333333`,
    positionId: null,
    status: r.status,
    wave: r.wave,
    startedAt: "2026-12-16T21:00:00Z",
    nextWaveAt: r.nextWaveAt,
  })),
});

const summary = (e: Entry) => ({
  membershipId: membership(e.n),
  userId: user(e.n),
  firstName: e.firstName,
  initial: e.firstName.charAt(0),
  level: 3.8,
  levelId: "int",
  gamesPlayed: 12,
  positionId: null,
  organiser: e.reason === "organiser",
  guest: false,
  leftLate: false,
  preferredPositionId: null,
});

const core = (server: Server) => ({
  id: GAME_ID,
  code: "V6GRP1",
  status: server.cancelled ? "cancelled" : "scheduled",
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
  spotsOpen: SPOTS - server.playing.length,
  groupId: GROUP_ID,
});

const detail = (server: Server) => ({
  ...core(server),
  openPositions: [{ positionId: null, open: SPOTS - server.playing.length }],
  organiser: summary(ORGANISER),
  players: server.playing.map(summary),
  myStatus: "organiser",
  myReservePlace: null,
  openToEveryone: false,
  requests: [],
  signUp: {
    state: server.state,
    opensAt: "2026-12-15T16:00:00Z",
    closesAt: "2026-12-16T18:00:00Z",
    lateAfter: "2026-12-16T20:00:00Z",
    prioritySubgroup: "a",
    myPositionId: null,
    myReason: null,
    belowMinimum: server.belowMinimum,
  },
  mySpotOffers: [],
  myAttendance: null,
  lateCancelHours: null,
  myLeftLate: false,
});

const game = (server: Server) => ({
  ...core(server),
  inviteLink: "https://courtal.ro/g/V6GRP1",
  cityId: "cluj",
  candidateDays: [],
  timeWindowIds: [],
  repeat: "weekly",
  openToEveryone: false,
  publicPositionIds: [],
  linkJoin: "instant",
  roster: [],
  createdAt: "2026-12-08T10:00:00Z",
});

async function setUp(page: Page, baseURL: string | undefined, changes: Partial<Server> = {}) {
  const server: Server = { ...fresh(), ...changes };
  await page.context().addCookies([{ name: "courtal_session", value: "e2e", url: baseURL! }]);
  await page.clock.setFixedTime(
    new Date(server.state === "decided" ? "2026-12-16T21:00:00Z" : "2026-12-15T17:00:00Z"),
  );
  await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: ME }));
  await page.route("**/api/v1/auth/csrf", (route: Route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/open-games?*", (route: Route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route("**/api/v1/chats?*", (route: Route) =>
    route.fulfill({ json: { items: [], nextCursor: null, unreadCount: 0 } }),
  );
  await page.route("**/api/v1/me/games?*", (route: Route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route(`**/api/v1/games/${GAME_ID}`, (route: Route) => route.fulfill({ json: game(server) }));
  await page.route(`**/api/v1/games/${GAME_ID}/detail`, (route: Route) =>
    route.fulfill({ json: detail(server) }),
  );
  await page.route(`**/api/v1/games/${GAME_ID}/cost-split`, (route: Route) =>
    route.fulfill({
      json: {
        priceRon: null,
        method: null,
        paymentDetails: null,
        filledSpots: server.playing.length,
        shareRon: null,
        requestsSentAt: null,
        players: [],
      },
    }),
  );
  await page.route(`**/api/v1/groups/${GROUP_ID}`, (route: Route) =>
    route.fulfill({
      json: {
        id: GROUP_ID,
        name: "Volei miercuri",
        sportId: "volleyball",
        role: "owner",
        code: "VOLEI1",
        inviteLink: "https://courtal.ro/j/VOLEI1",
        members: [],
        waitingRequests: 0,
      },
    }),
  );
  await page.route(`**/api/v1/games/${GAME_ID}/sign-ups`, (route: Route) =>
    route.fulfill({ json: list(server) }),
  );
  await page.route(`**/api/v1/games/${GAME_ID}/sign-ups/*/move`, (route: Route) => {
    const membershipId = new URL(route.request().url()).pathname.split("/").slice(-2)[0];
    const { to } = route.request().postDataJSON() as { to: "playing" | "reserves" };
    server.moves.push(`${to} ${membershipId}`);
    if (to === "playing") {
      if (server.playing.length >= SPOTS) {
        return route.fulfill({
          status: 409,
          contentType: "application/problem+json",
          body: JSON.stringify({
            type: "https://courtal.app/problems/game-full",
            title: "game-full",
            status: 409,
          }),
        });
      }
      const moved = server.reserves.find((e) => membership(e.n) === membershipId)!;
      server.reserves = server.reserves.filter((e) => e !== moved);
      server.playing.push({ ...moved, reason: "moved_by_organiser" });
    } else {
      const moved = server.playing.find((e) => membership(e.n) === membershipId)!;
      server.playing = server.playing.filter((e) => e !== moved);
      server.reserves.unshift({ ...moved, reason: "moved_by_organiser" });
      if (server.state === "decided") server.open += 1;
    }
    return route.fulfill({ json: list(server) });
  });
  await page.route(`**/api/v1/games/${GAME_ID}/replacements`, (route: Route) => {
    server.started.push(route.request().postDataJSON());
    server.open -= 1;
    server.replacements.unshift({ wave: 1, nextWaveAt: "2026-12-16T21:30:00Z", status: "running" });
    return route.fulfill({ json: list(server) });
  });
  await page.route(`**/api/v1/games/${GAME_ID}/play-anyway`, (route: Route) => {
    server.belowMinimum = "playing";
    return route.fulfill({ json: detail(server) });
  });
  await page.route(`**/api/v1/games/${GAME_ID}/cancel`, (route: Route) => {
    server.cancelled += 1;
    return route.fulfill({ json: game(server) });
  });
  return server;
}

const SHEET = 'dialog[data-sheet="game"]';
const sheet = (page: Page) => page.locator(SHEET);
const playing = (page: Page) => sheet(page).getByRole("list", { name: "Playing" });
const reserves = (page: Page) => sheet(page).getByRole("list", { name: "Reserves" });
const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });

async function openSheet(page: Page) {
  await page.goto(`/games?view=list&sheet=game:${GAME_ID}`);
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
  await expect(sheet(page).getByText("Organised by you")).toBeVisible();
}

test.describe("The organiser's list", () => {
  test("before the close, says the list is provisional and gives each place its reason", async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL);
    await openSheet(page);
    await expect(sheet(page).getByText("The list is provisional until Wed 16 Dec, 20:00.")).toBeVisible();
    const rows = playing(page).getByRole("listitem");
    await expect(rows).toHaveCount(6);
    await expect(rows.nth(0)).toContainText("Organiser");
    await expect(rows.nth(1)).toContainText("Group A has priority");
    await expect(rows.nth(2)).toContainText("Signed up at 18:04");
    await expect(rows.nth(3)).toContainText("Sat out last time");
    // The organiser cannot be moved.
    await expect(rows.nth(0).getByRole("button")).toHaveCount(0);
    await expect(reserves(page).getByRole("listitem")).toHaveText(/1\. Vlad.*Cancelled late last time/);
    // Not signed up yet and Not this week are folded away.
    await expect(sheet(page).getByText("Dan")).toBeHidden();
    await sheet(page).getByText("Not signed up yet (2)").click();
    await expect(sheet(page).getByText("Dan")).toBeVisible();
    await expect(sheet(page).getByText("Not this week (1)")).toBeVisible();
    // No replacement before the close.
    await expect(sheet(page).getByRole("button", { name: "Find a replacement" })).toHaveCount(0);

    await expectLayoutOk(page, { within: SHEET });
    const results = await new AxeBuilder({ page }).include(SHEET).analyze();
    expect(results.violations).toEqual([]);
  });

  test("moves a player to the reserves and another to playing by hand", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openSheet(page);
    await playing(page).getByRole("button", { name: "Move to reserves: Mara" }).click();
    await expect(toast(page, "Mara moved")).toBeVisible();
    await expect(reserves(page).getByRole("listitem").first()).toContainText("1. Mara");
    await expect(reserves(page).getByRole("listitem").first()).toContainText("Moved by you");
    await expect(playing(page).getByRole("listitem")).toHaveCount(5);

    await reserves(page).getByRole("button", { name: "Move to playing: Vlad" }).click();
    await expect(playing(page).getByRole("listitem").last()).toContainText("Vlad");
    await expect(playing(page).getByRole("listitem").last()).toContainText("Moved by you");
    expect(server.moves).toEqual([`reserves ${membership(5)}`, `playing ${membership(7)}`]);
  });

  test("says there is no free spot when playing is full", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openSheet(page);
    await reserves(page).getByRole("button", { name: "Move to playing: Vlad" }).click();
    await expect(toast(page, "There is no free spot. Move someone to the reserves first.")).toBeVisible();
    await expect(reserves(page).getByRole("listitem")).toHaveCount(1);
  });

  test("after the close, starts a replacement for a free spot and shows the wave", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL, {
      state: "decided",
      playing: fresh().playing.slice(0, 5),
      reserves: [],
      open: 1,
      left: [{ firstName: "Ioana", lateCancel: true }],
    });
    await openSheet(page);
    await expect(sheet(page).getByText("The list is provisional", { exact: false })).toHaveCount(0);
    await sheet(page).getByText("Not this week (2)").click();
    await expect(sheet(page).getByText("Left late")).toBeVisible();

    await sheet(page).getByRole("button", { name: "Find a replacement" }).click();
    await expect(sheet(page).getByText("Looking for a replacement, wave 1")).toBeVisible();
    await expect(sheet(page).getByText("Next wave Wed 16 Dec, 23:30")).toBeVisible();
    await expect(sheet(page).getByRole("button", { name: "Find a replacement" })).toHaveCount(0);
    expect(server.started).toEqual([{ positionId: null }]);
    await expectLayoutOk(page, { within: SHEET });
  });

  test("shows a replacement that found nobody", async ({ page, baseURL }) => {
    await setUp(page, baseURL, {
      state: "decided",
      playing: fresh().playing.slice(0, 5),
      reserves: [],
      replacements: [{ wave: 3, nextWaveAt: null, status: "no_taker" }],
    });
    await openSheet(page);
    await expect(sheet(page).getByText("Nobody took the spot")).toBeVisible();
  });

  test("when nobody has signed up, asks you to share the group's link", async ({ page, baseURL }) => {
    await setUp(page, baseURL, { playing: [ORGANISER], reserves: [], notAnswered: ["Ana", "Radu", "Dan"] });
    await openSheet(page);
    await expect(sheet(page).getByText("Nobody has signed up yet.", { exact: true })).toBeVisible();
    await expect(sheet(page).getByRole("button", { name: "Share the group's link" })).toBeVisible();
  });

  test("works with the keyboard", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openSheet(page);
    await playing(page).getByRole("button", { name: "Move to reserves: Ioana" }).focus();
    await page.keyboard.press("Enter");
    await expect(toast(page, "Ioana moved")).toBeVisible();
    await sheet(page).getByText("Not this week (1)").focus();
    await page.keyboard.press("Enter");
    await expect(sheet(page).getByText("Paul")).toBeVisible();
    expect(server.moves).toHaveLength(1);
  });
});

test.describe("Not enough players (COURTAL-193)", () => {
  const short = () => ({
    state: "decided" as const,
    playing: fresh().playing.slice(0, 4),
    reserves: [],
    belowMinimum: "waiting" as const,
  });

  test("plays anyway", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL, short());
    await openSheet(page);
    const question = sheet(page).getByRole("region", { name: "Not enough players" });
    await expect(question).toContainText("fewer players have a spot than your minimum");
    await expectLayoutOk(page, { within: SHEET });
    const results = await new AxeBuilder({ page }).include(SHEET).analyze();
    expect(results.violations).toEqual([]);
    await question.getByRole("button", { name: "Play anyway" }).click();
    await expect(toast(page, "The game goes ahead")).toBeVisible();
    await expect(sheet(page).getByRole("region", { name: "Not enough players" })).toHaveCount(0);
    expect(server.belowMinimum).toBe("playing");
  });

  test("cancels the game, after asking", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL, short());
    await openSheet(page);
    const question = sheet(page).getByRole("region", { name: "Not enough players" });
    await question.getByRole("button", { name: "Cancel the game" }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "Keep it" }).click();
    expect(server.cancelled).toBe(0);
    await question.getByRole("button", { name: "Cancel the game" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancel game" }).click();
    await expect.poll(() => server.cancelled).toBe(1);
  });

  test("does not ask when the minimum was reached", async ({ page, baseURL }) => {
    await setUp(page, baseURL, { state: "decided" });
    await openSheet(page);
    await expect(sheet(page).getByText("Organised by you")).toBeVisible();
    await expect(sheet(page).getByRole("region", { name: "Not enough players" })).toHaveCount(0);
  });
});

test.describe("The organiser's list in Romanian", () => {
  test.use({ locale: "ro-RO" });

  test("shows the list in Romanian", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: { ...ME, language: "ro" } }));
    await page.goto(`/games?view=list&sheet=game:${GAME_ID}`);
    await expect(sheet(page).getByText("Lista e provizorie până mie 16 dec, 20:00.")).toBeVisible();
    await expect(sheet(page).getByRole("list", { name: "Joacă" }).getByRole("listitem").nth(1)).toContainText(
      "Grupa A are prioritate",
    );
    await expect(sheet(page).getByRole("button", { name: "Mută la rezerve: Mara" })).toBeVisible();
    await expectLayoutOk(page, { within: SHEET });
  });
});
