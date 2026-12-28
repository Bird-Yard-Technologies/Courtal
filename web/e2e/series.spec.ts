import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * Repeating games (COURTAL-92). The tests play the backend with page.route and keep the series, so
 * pausing, resuming, ending and editing change what the next answer says. The time is fixed at Thursday
 * 10 December 2026, 15:00 in Cluj.
 *
 * - The organiser's game is your Football 6v6 at Făget, every Saturday at 19:00; this one is on Saturday
 *   12 December, and the next one to add is on 19 December.
 * - The player's game is Mara's Tennis doubles at Clujana on Friday 11 December at 19:00, which kept your
 *   spot from last time (decision D8).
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
const SERIES_ID = "9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f";
const DAN_ID = "cccc1111-1111-4111-8111-111111111111";

type SeriesStatus = "active" | "paused" | "ended";
type Repeat = "once" | "weekly" | "biweekly";

type Server = {
  /** `null` for a game that does not repeat. */
  status: SeriesStatus | null;
  repeat: Repeat;
  levelId: string;
  /** Dan joined last time and has not confirmed this game yet. */
  dan: boolean;
  /** What the next change to the series answers instead of doing it. */
  refuse?: string;
  seriesCalls: unknown[];
  /** What each cancelling of the game asked for. */
  cancelled: string[];
  saved: { scope: string | null; body: { repeat: Repeat; levelId: string } }[];
};

const series = (server: Server) =>
  server.status === null
    ? undefined
    : {
        id: SERIES_ID,
        repeat: server.repeat === "once" ? "weekly" : server.repeat,
        status: server.status,
        weekday: "sat",
        startTime: "19:00",
        endsOn: null,
        nextDay: server.status === "ended" ? null : "2026-12-19",
        latestGameId: GAME_ID,
      };

const POSITIONS = [
  ["gk", 2],
  ["def", 4],
  ["mid", 4],
  ["fwd", 2],
] as const;

type Member = { userId: string | null; firstName: string; positionId: string; organiser?: boolean };

const members = (server: Server): Member[] => [
  { userId: ME_ID, firstName: "Iarina", positionId: "gk", organiser: true },
  { userId: null, firstName: "Vlad", positionId: "def" },
  ...(server.dan ? [{ userId: DAN_ID, firstName: "Dan", positionId: "mid" }] : []),
];

const core = (server: Server) => ({
  id: GAME_ID,
  code: "7KQ2WD",
  status: "scheduled",
  title: "Football 6v6",
  sportId: "football",
  formatId: "6v6",
  positionsEnabled: true,
  levelId: server.levelId,
  venue: { id: "faget", name: "Făget Sport Arena" },
  court: "have",
  startsAt: "2026-12-12T17:00:00Z",
  endsAt: "2026-12-12T18:30:00Z",
  lengthMinutes: 90,
  spotsOpen: 12 - members(server).length,
});

/** The game sheet's answer for the organiser: it says nothing about the series. */
const detail = (server: Server) => {
  const players = members(server).map((m, i) => ({
    membershipId: `0000000${i}-2222-4222-8222-222222222222`,
    userId: m.userId,
    firstName: m.firstName,
    initial: m.firstName.charAt(0),
    level: null,
    levelId: null,
    gamesPlayed: 12,
    positionId: m.positionId,
    organiser: m.organiser ?? false,
    guest: m.userId === null,
  }));
  return {
    ...core(server),
    openPositions: POSITIONS.map(([positionId, total]) => ({
      positionId,
      open: total - players.filter((p) => p.positionId === positionId).length,
    })),
    organiser: players[0],
    players,
    myStatus: "organiser",
    openToEveryone: false,
    requests: [],
  };
};

/** The game as the organiser's API gives it: with its series, and who has not confirmed. */
const game = (server: Server) => ({
  ...core(server),
  inviteLink: "https://courtal.ro/g/7KQ2WD",
  cityId: "cluj",
  candidateDays: [],
  timeWindowIds: [],
  series: series(server),
  repeat: server.status === null || server.status === "ended" ? "once" : server.repeat,
  openToEveryone: false,
  publicPositionIds: [],
  linkJoin: "instant",
  roster: POSITIONS.map(([positionId, total]) => {
    const players = members(server).filter((m) => m.positionId === positionId);
    return {
      positionId,
      total,
      filled: players.length,
      players: players.map((m) => ({
        userId: m.userId,
        firstName: m.firstName,
        initial: m.firstName.charAt(0),
        organiser: m.organiser ?? false,
        guest: m.userId === null,
        confirmed: m.userId !== DAN_ID,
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

/** What every test here needs answered: you, and the lists around the sheets. */
async function basics(page: Page, baseURL: string | undefined) {
  await page.context().addCookies([{ name: "courtal_session", value: "e2e", url: baseURL! }]);
  await page.clock.setFixedTime(new Date("2026-12-10T13:00:00Z"));
  await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: ME }));
  await page.route("**/api/v1/auth/csrf", (route: Route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/chats?*", (route: Route) =>
    route.fulfill({ json: { items: [], nextCursor: null, unreadCount: 0 } }),
  );
  await page.route("**/api/v1/me/played-with", (route: Route) => route.fulfill({ json: [] }));
}

async function setUp(page: Page, baseURL: string | undefined, changes: Partial<Server> = {}) {
  const server: Server = {
    status: "active",
    repeat: "weekly",
    levelId: "int",
    dan: false,
    seriesCalls: [],
    cancelled: [],
    saved: [],
    ...changes,
  };
  await basics(page, baseURL);
  await page.route("**/api/v1/open-games?*", (route: Route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route("**/api/v1/me/games?*", (route: Route) => {
    const role = new URL(route.request().url()).searchParams.get("role");
    const items =
      role === "organised"
        ? [
            {
              id: GAME_ID,
              title: "Football 6v6",
              sportId: "football",
              venue: { id: "faget", name: "Făget Sport Arena" },
              startsAt: "2026-12-12T17:00:00Z",
              status: "scheduled",
              myStatus: "organiser",
              organiserFirstName: "Iarina",
              filled: members(server).length,
              total: 12,
              waitingRequests: 0,
            },
          ]
        : [];
    return route.fulfill({ json: { items, nextCursor: null } });
  });
  await page.route(
    (url) => url.pathname === `/api/v1/games/${GAME_ID}`,
    (route: Route) => {
      if (route.request().method() === "PUT") {
        const body = route.request().postDataJSON() as { repeat: Repeat; levelId: string };
        const scope = new URL(route.request().url()).searchParams.get("scope");
        server.saved.push({ scope, body });
        server.levelId = body.levelId;
        // As the API does: turning Repeat on starts a series, and "This and the next ones" changes it.
        if (server.status === null && body.repeat !== "once") {
          server.status = "active";
          server.repeat = body.repeat;
        } else if (scope === "following") {
          if (body.repeat === "once") server.status = "ended";
          else server.repeat = body.repeat;
        }
      }
      return route.fulfill({ json: game(server) });
    },
  );
  await page.route(`**/api/v1/games/${GAME_ID}/detail`, (route: Route) =>
    route.fulfill({ json: detail(server) }),
  );
  await page.route(`**/api/v1/games/${GAME_ID}/cancel**`, (route: Route) => {
    server.cancelled.push(new URL(route.request().url()).search);
    return route.fulfill({ json: { ...game(server), status: "cancelled" } });
  });
  await page.route(`**/api/v1/series/${SERIES_ID}`, (route: Route) => {
    if (route.request().method() !== "PUT") return route.fulfill({ json: series(server) });
    const body = route.request().postDataJSON() as { status: SeriesStatus; endsOn: string | null };
    server.seriesCalls.push(body);
    if (server.refuse) {
      const refused = server.refuse;
      server.refuse = undefined;
      // Someone ended it in the meantime, on another device.
      if (refused === "series-ended") server.status = "ended";
      return route.fulfill(problem(refused));
    }
    server.status = body.status;
    return route.fulfill({ json: series(server) });
  });
  return server;
}

const SHEET = 'dialog[data-sheet="game"]';
const EDIT = 'dialog[data-sheet="edit"]';
const sheet = (page: Page) => page.locator(SHEET);
const editSheet = (page: Page) => page.locator(EDIT);
const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });
const info = (page: Page, label: string) => sheet(page).locator("dt", { hasText: label }).locator("+ dd");
const repeats = (page: Page) => sheet(page).getByRole("group", { name: "Repeats" });
const players = (page: Page) => sheet(page).getByRole("list", { name: "Players" });
/** Your own game's card on the Games tab, behind the sheet. */
const card = (page: Page) => page.getByRole("button", { name: /^Football 6v6 at Făget Sport Arena/ });

/** Opens the Games tab with the organiser sheet over it. `mine` is "Organised by you" in the page's language. */
async function openSheet(page: Page, mine = "Organised by you") {
  await page.goto(`/games?view=list&sheet=game:${GAME_ID}`);
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
  await expect(sheet(page).getByText(mine)).toBeVisible();
}

async function openEdit(page: Page) {
  await openSheet(page);
  await sheet(page).getByRole("button", { name: "Edit game" }).click();
  await expect(editSheet(page).getByRole("button", { name: "Save changes" })).toBeEnabled();
  return editSheet(page);
}

test.describe("A repeating game, for its organiser", () => {
  test("says how it repeats, on the sheet and on the card", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openSheet(page);

    await expect(info(page, "When")).toHaveText("Every Saturday, 19:00-20:30");
    const block = repeats(page);
    await expect(block.getByText("Every Saturday at 19:00")).toBeVisible();
    await expect(block.getByText("The game on Sat 19 Dec is added 3 days before it.")).toBeVisible();
    await expect(block.getByRole("button", { name: "Pause" })).toBeVisible();
    await expect(block.getByRole("button", { name: "End series" })).toBeVisible();
    await expect(block.getByRole("button", { name: "Resume" })).toHaveCount(0);

    await block.scrollIntoViewIfNeeded();
    await expectLayoutOk(page, { within: SHEET });
    const results = await new AxeBuilder({ page }).include(SHEET).analyze();
    expect(results.violations).toEqual([]);

    // The card says "Every Sat" where "Your game" goes, in the list and in the calendar.
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
    await expect(card(page)).toContainText("Every Sat");
    await page.goto("/games?view=calendar&day=2026-12-12");
    await expect(card(page)).toContainText("Every Sat");
    await expect(card(page)).not.toContainText("Your game");
    await expectLayoutOk(page);
  });

  test("says every other Saturday for a game every two weeks", async ({ page, baseURL }) => {
    await setUp(page, baseURL, { repeat: "biweekly" });
    await openSheet(page);
    await expect(info(page, "When")).toHaveText("Every other Saturday, 19:00-20:30");
    await expect(repeats(page).getByText("Every other Saturday at 19:00")).toBeVisible();
  });

  test("has no series on a game that does not repeat", async ({ page, baseURL }) => {
    await setUp(page, baseURL, { status: null, repeat: "once" });
    await openSheet(page);
    await expect(info(page, "When")).toHaveText("Sat 12 Dec, 19:00-20:30");
    await expect(sheet(page).getByRole("button", { name: "Cancel game" })).toBeVisible();
    await expect(repeats(page)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(card(page)).toBeVisible();
    await expect(card(page)).not.toContainText("Every Sat");
  });

  test("pauses and resumes the series", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openSheet(page);
    const block = repeats(page);

    await block.getByRole("button", { name: "Pause" }).click();
    await expect(toast(page, "Series paused")).toBeVisible();
    await expect(block.getByText("Paused. No new games until you resume.")).toBeVisible();
    await expect(block.getByRole("button", { name: "Pause" })).toHaveCount(0);
    await expect(block.getByRole("button", { name: "End series" })).toBeVisible();
    expect(server.seriesCalls).toEqual([{ status: "paused", endsOn: null }]);
    await block.scrollIntoViewIfNeeded();
    await expectLayoutOk(page, { within: SHEET });

    // It is still paused after a reload, and still a repeating game.
    await page.reload();
    await expect(repeats(page).getByText("Paused. No new games until you resume.")).toBeVisible();
    await expect(info(page, "When")).toHaveText("Every Saturday, 19:00-20:30");

    await repeats(page).getByRole("button", { name: "Resume" }).click();
    await expect(toast(page, "Series resumed")).toBeVisible();
    await expect(repeats(page).getByText("The game on Sat 19 Dec is added 3 days before it.")).toBeVisible();
    await expect(repeats(page).getByRole("button", { name: "Pause" })).toBeVisible();
    expect(server.seriesCalls).toEqual([
      { status: "paused", endsOn: null },
      { status: "active", endsOn: null },
    ]);
  });

  test("ends the series after asking, and the game stays", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openSheet(page);

    await repeats(page).getByRole("button", { name: "End series" }).click();
    const dialog = page.getByRole("alertdialog", { name: "End this series?" });
    await expect(dialog.getByText("No new games are added. This game stays.")).toBeVisible();
    await dialog.getByRole("button", { name: "Keep it" }).click();
    await expect(dialog).toHaveCount(0);
    expect(server.seriesCalls).toEqual([]);

    await repeats(page).getByRole("button", { name: "End series" }).click();
    await dialog.getByRole("button", { name: "End series" }).click();
    await expect(toast(page, "Series ended")).toBeVisible();
    expect(server.seriesCalls).toEqual([{ status: "ended", endsOn: null }]);

    // The game is a game of its own again: its date, no series, and still there.
    await expect(repeats(page)).toHaveCount(0);
    await expect(info(page, "When")).toHaveText("Sat 12 Dec, 19:00-20:30");
    await expect(sheet(page).getByRole("button", { name: "Cancel game" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(card(page)).toBeVisible();
    await expect(card(page)).not.toContainText("Every Sat");
  });

  test("cancelling the game says that the series goes on, or ends it too (COURTAL-395)", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    await openSheet(page);
    await sheet(page).getByRole("button", { name: "Cancel game" }).click();
    const dialog = page.getByRole("alertdialog", { name: "Cancel this game?" });
    await expect(dialog).toContainText("The series goes on, the next game is Sat 19 Dec.");
    await dialog.getByRole("checkbox", { name: "Stop the next games too" }).check();
    await expect(dialog).not.toContainText("The series goes on");
    await dialog.getByRole("button", { name: "Cancel game" }).click();
    await expect(toast(page, "Game cancelled and series ended. Your players get a message.")).toBeVisible();
    expect(server.cancelled).toEqual(["?endSeries=true"]);
  });

  test("works with the keyboard", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openSheet(page);
    await repeats(page).getByRole("button", { name: "Pause" }).focus();
    await page.keyboard.press("Enter");
    await expect(toast(page, "Series paused")).toBeVisible();
    await repeats(page).getByRole("button", { name: "End series" }).focus();
    await page.keyboard.press("Space");
    const dialog = page.getByRole("alertdialog", { name: "End this series?" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    expect(server.seriesCalls).toEqual([{ status: "paused", endsOn: null }]);
  });

  test("says so when the series cannot be changed, and shows how it is now", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL, { refuse: "series-ended" });
    await openSheet(page);
    await repeats(page).getByRole("button", { name: "Pause" }).click();
    await expect(toast(page, "The series could not be changed. Try again.")).toBeVisible();
    // It had been ended elsewhere: the sheet loads the game again and the series is gone.
    await expect(repeats(page)).toHaveCount(0);
    expect(server.seriesCalls).toHaveLength(1);
  });

  test("marks a player who has not confirmed this game yet", async ({ page, baseURL }) => {
    await setUp(page, baseURL, { dan: true });
    await openSheet(page);
    const rows = players(page).getByRole("listitem");
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(1)).toContainText("Defender");
    await expect(rows.nth(1)).not.toContainText("not confirmed yet");
    await expect(rows.nth(2)).toContainText("Dan");
    await expect(rows.nth(2)).toContainText("Midfielder, not confirmed yet");
    await rows.nth(2).scrollIntoViewIfNeeded();
    await expectLayoutOk(page, { within: SHEET });
  });

  test.describe("in a Romanian browser", () => {
    test.use({ locale: "ro-RO" });

    test("is in Romanian", async ({ page, baseURL }) => {
      await setUp(page, baseURL);
      await openSheet(page, "Organizat de tine");
      await expect(sheet(page).locator("dt", { hasText: "Când" }).locator("+ dd")).toHaveText(
        "În fiecare sâmbătă, 19:00-20:30",
      );
      const block = sheet(page).getByRole("group", { name: "Se repetă" });
      await expect(block.getByText("În fiecare sâmbătă la 19:00")).toBeVisible();
      await expect(block.getByText("Meciul din Sâm 19 dec se adaugă cu 3 zile înainte.")).toBeVisible();
      await block.getByRole("button", { name: "Pune pauză" }).click();
      await expect(toast(page, "Serie pusă pe pauză")).toBeVisible();
      await expect(block.getByText("În pauză. Nu se adaugă meciuri noi până reiei seria.")).toBeVisible();
      await expect(block.getByRole("button", { name: "Reia" })).toBeVisible();
      await block.scrollIntoViewIfNeeded();
      await expectLayoutOk(page, { within: SHEET });

      await block.getByRole("button", { name: "Încheie seria" }).click();
      const dialog = page.getByRole("alertdialog", { name: "Închei această serie?" });
      await expect(dialog.getByText("Nu se mai adaugă meciuri noi. Acest meci rămâne.")).toBeVisible();
      await dialog.getByRole("button", { name: "Păstrează-l" }).click();

      await page.keyboard.press("Escape");
      await expect(page.getByRole("button", { name: /^Football 6v6 la Făget Sport Arena/ })).toContainText(
        "În fiecare sâm",
      );
    });
  });
});

test.describe("Editing a game of a series", () => {
  test("changes only this game unless you say otherwise", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    const e = await openEdit(page);

    const scope = e.getByRole("radiogroup", { name: "Apply changes to" });
    await expect(scope.getByRole("radio", { name: "Only this game" })).toBeChecked();
    await expect(scope.getByRole("radio", { name: "This and the next ones" })).not.toBeChecked();
    // How the series repeats is not this one game's to change.
    await expect(e.getByRole("radiogroup", { name: "Repeat" })).toHaveCount(0);
    await expectLayoutOk(page, { within: EDIT });
    const results = await new AxeBuilder({ page }).include(EDIT).analyze();
    expect(results.violations).toEqual([]);

    await e.getByRole("radio", { name: "Advanced" }).check();
    await e.getByRole("button", { name: "Save changes" }).click();
    await expect(toast(page, "Game updated")).toBeVisible();
    await expect(e).toHaveCount(0);
    expect(server.saved).toHaveLength(1);
    expect(server.saved[0].scope).toBe("this");
    expect(server.saved[0].body).toMatchObject({ levelId: "adv", repeat: "weekly" });
    await expect(info(page, "Level")).toHaveText("Advanced");
    await expect(info(page, "When")).toHaveText("Every Saturday, 19:00-20:30");
  });

  test("changes this and the next ones, and how they repeat", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    const e = await openEdit(page);

    await e.getByRole("radio", { name: "This and the next ones" }).check();
    const repeat = e.getByRole("radiogroup", { name: "Repeat" });
    await expect(repeat.getByRole("radio", { name: "Weekly", exact: true })).toBeChecked();
    await expect(e.locator('[data-part="locked"]')).toHaveCount(0);
    await repeat.getByRole("radio", { name: "Biweekly" }).check();
    await expect(
      e.getByText("Every other Saturday at 19:00. Your players get the invite each time."),
    ).toBeVisible();
    await repeat.scrollIntoViewIfNeeded();
    await expectLayoutOk(page, { within: EDIT });

    await e.getByRole("button", { name: "Save changes" }).click();
    await expect(toast(page, "Game updated")).toBeVisible();
    expect(server.saved).toHaveLength(1);
    expect(server.saved[0].scope).toBe("following");
    expect(server.saved[0].body).toMatchObject({ repeat: "biweekly" });
    // Back on the organiser sheet, which shows the series as it is now.
    await expect(info(page, "When")).toHaveText("Every other Saturday, 19:00-20:30");
    await expect(repeats(page).getByText("Every other Saturday at 19:00")).toBeVisible();
  });

  test("keeps how the series repeats when you go back to only this game", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    const e = await openEdit(page);
    await e.getByRole("radio", { name: "This and the next ones" }).check();
    await e.getByRole("radiogroup", { name: "Repeat" }).getByRole("radio", { name: "Once" }).check();
    await e.getByRole("radio", { name: "Only this game" }).check();
    await expect(e.getByRole("radiogroup", { name: "Repeat" })).toHaveCount(0);
    await e.getByRole("button", { name: "Save changes" }).click();
    await expect(toast(page, "Game updated")).toBeVisible();
    expect(server.saved[0].scope).toBe("this");
    expect(server.saved[0].body.repeat).toBe("weekly");
    await expect(repeats(page)).toBeVisible();
  });

  test("stops repeating with Once for this and the next ones", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    const e = await openEdit(page);
    await e.getByRole("radio", { name: "This and the next ones" }).check();
    await e.getByRole("radiogroup", { name: "Repeat" }).getByRole("radio", { name: "Once" }).check();
    await e.getByRole("button", { name: "Save changes" }).click();
    await expect(toast(page, "Game updated")).toBeVisible();
    expect(server.saved[0]).toMatchObject({ scope: "following", body: { repeat: "once" } });
    await expect(info(page, "When")).toHaveText("Sat 12 Dec, 19:00-20:30");
    await expect(repeats(page)).toHaveCount(0);
  });

  test("starts on only this game each time it opens", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    const e = await openEdit(page);
    await e.getByRole("radio", { name: "This and the next ones" }).check();
    await page.keyboard.press("Escape");
    await expect(e).toHaveCount(0);
    await sheet(page).getByRole("button", { name: "Edit game" }).click();
    await expect(editSheet(page).getByRole("radio", { name: "Only this game" })).toBeChecked();
  });

  test("a game that does not repeat has no such choice, and Repeat starts a series", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL, { status: null, repeat: "once" });
    const e = await openEdit(page);
    await expect(e.getByRole("radiogroup", { name: "Apply changes to" })).toHaveCount(0);
    const repeat = e.getByRole("radiogroup", { name: "Repeat" });
    await repeat.getByRole("radio", { name: "Weekly", exact: true }).check();
    await e.getByRole("button", { name: "Save changes" }).click();
    await expect(toast(page, "Game updated")).toBeVisible();
    expect(server.saved[0]).toMatchObject({ scope: null, body: { repeat: "weekly" } });
    // The series shows on the organiser sheet at once.
    await expect(info(page, "When")).toHaveText("Every Saturday, 19:00-20:30");
    await expect(repeats(page).getByRole("button", { name: "Pause" })).toBeVisible();
  });

  test.describe("in a Romanian browser", () => {
    test.use({ locale: "ro-RO" });

    test("asks in Romanian", async ({ page, baseURL }) => {
      await setUp(page, baseURL);
      await openSheet(page, "Organizat de tine");
      await sheet(page).getByRole("button", { name: "Editează meciul" }).click();
      const scope = editSheet(page).getByRole("radiogroup", { name: "Aplică modificările pentru" });
      await expect(scope.getByRole("radio", { name: "Doar acest meci" })).toBeChecked();
      await scope.getByRole("radio", { name: "Acesta și următoarele" }).check();
      await expect(editSheet(page).getByRole("radiogroup", { name: "Repetare" })).toBeVisible();
      await expectLayoutOk(page, { within: EDIT });
    });
  });
});

// ---------- The player's side: a spot kept from last time (decision D8) ----------

const TENNIS_ID = "1f3a5b7c-9d1e-4f2a-b4c6-8e0f2a4b6c8d";
const MARA_ID = "7d8e9f0a-1b2c-4d3e-8f4a-5b6c7d8e9f0a";
const CLUJANA = { id: "clujana", name: "Terenuri tenis Clujana" };

type MyStatus = "to_confirm" | "accepted" | null;
type PlayerServer = {
  status: MyStatus;
  confirmed: number;
  left: number;
  /** What Confirm answers instead of confirming: a problem type, or "fail" for no answer. */
  refuse?: string;
};

const person = (userId: string, firstName: string, organiser = false) => ({
  membershipId: null,
  userId,
  firstName,
  initial: firstName.charAt(0),
  level: null,
  levelId: "int",
  gamesPlayed: 12,
  positionId: null,
  organiser,
  guest: false,
});

const tennisDetail = (status: MyStatus) => {
  const mine = status === null ? [] : [person(ME_ID, "Iarina")];
  return {
    id: TENNIS_ID,
    code: "4TNS2D",
    status: "scheduled",
    title: "Tennis doubles",
    sportId: "tennis",
    formatId: "doubles",
    positionsEnabled: false,
    levelId: "int",
    venue: CLUJANA,
    court: "have",
    startsAt: "2026-12-11T17:00:00Z",
    endsAt: "2026-12-11T18:30:00Z",
    lengthMinutes: 90,
    spotsOpen: 2 - mine.length,
    openPositions: [{ positionId: null, open: 2 - mine.length }],
    organiser: person(MARA_ID, "Mara", true),
    players: [person(MARA_ID, "Mara", true), person(DAN_ID, "Dan"), ...mine],
    myStatus: status,
  };
};

const tennisCard = (status: MyStatus) => ({
  id: TENNIS_ID,
  title: "Tennis doubles",
  sportId: "tennis",
  formatId: "doubles",
  venue: CLUJANA,
  startsAt: "2026-12-11T17:00:00Z",
  lengthMinutes: 90,
  levelId: "int",
  filled: status === null ? 2 : 3,
  total: 4,
  publicPositions: [{ positionId: null, open: status === null ? 2 : 1 }],
  organiserFirstName: "Mara",
  myStatus: status,
});

async function setUpPlayer(page: Page, baseURL: string | undefined, changes: Partial<PlayerServer> = {}) {
  const server: PlayerServer = { status: "to_confirm", confirmed: 0, left: 0, ...changes };
  await basics(page, baseURL);
  // The list keeps what it said when the page loaded, as a real list would until it is loaded again.
  const listed = server.status;
  await page.route("**/api/v1/open-games?*", (route: Route) =>
    route.fulfill({ json: { items: [tennisCard(listed)], nextCursor: null } }),
  );
  await page.route("**/api/v1/me/games?*", (route: Route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route(`**/api/v1/games/${TENNIS_ID}/detail`, (route: Route) =>
    route.fulfill({ json: tennisDetail(server.status) }),
  );
  await page.route(`**/api/v1/games/${TENNIS_ID}/my-spot`, (route: Route) => {
    server.left += 1;
    server.status = null;
    return route.fulfill({ status: 204 });
  });
  await page.route(`**/api/v1/games/${TENNIS_ID}/my-spot/confirm`, (route: Route) => {
    if (server.refuse === "fail") return route.abort();
    if (server.refuse) return route.fulfill(problem(server.refuse));
    server.confirmed += 1;
    server.status = "accepted";
    return route.fulfill({ json: tennisDetail(server.status) });
  });
  return server;
}

const tennis = (page: Page) =>
  page.getByRole("button", { name: /^Tennis doubles at Terenuri tenis Clujana/ });

async function openTennis(page: Page) {
  await page.goto("/games?view=list");
  await expect(tennis(page)).toBeVisible();
  await tennis(page).click();
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
}

test.describe("A spot kept from last time, for the player", () => {
  test("asks you to confirm, on the card and on the sheet", async ({ page, baseURL }) => {
    const server = await setUpPlayer(page, baseURL);
    await page.goto("/games?view=list");
    await expect(tennis(page)).toContainText("Confirm");
    await expect(tennis(page)).not.toContainText("You're in");
    await expectLayoutOk(page);

    await tennis(page).click();
    const s = sheet(page);
    await expect(s).toHaveAttribute("data-state", "open");
    await expect(s.getByText("Your spot is kept from last time.")).toBeVisible();
    await expect(s.getByRole("button", { name: "Leave this game" })).toBeVisible();
    await expect(s.getByRole("button", { name: "Group chat" })).toHaveCount(0);
    await expectLayoutOk(page, { within: SHEET });
    const results = await new AxeBuilder({ page }).include(SHEET).analyze();
    expect(results.violations).toEqual([]);

    await s.getByRole("button", { name: "Confirm your spot" }).click();
    await expect(toast(page, "Confirmed. You're in.")).toBeVisible();
    expect(server.confirmed).toBe(1);
    await expect(s.getByText("You're in", { exact: true })).toBeVisible();
    await expect(s.getByRole("button", { name: "Confirm your spot" })).toHaveCount(0);
    await expect(s.getByRole("button", { name: "Group chat" })).toBeVisible();

    // The card behind the sheet follows at once.
    await page.keyboard.press("Escape");
    await expect(s).toHaveCount(0);
    await expect(tennis(page)).toContainText("You're in");
  });

  test("confirms with the keyboard", async ({ page, baseURL }) => {
    const server = await setUpPlayer(page, baseURL);
    await openTennis(page);
    await sheet(page).getByRole("button", { name: "Confirm your spot" }).focus();
    await page.keyboard.press("Enter");
    await expect(toast(page, "Confirmed. You're in.")).toBeVisible();
    expect(server.confirmed).toBe(1);
  });

  test("leaving says no and frees the spot", async ({ page, baseURL }) => {
    const server = await setUpPlayer(page, baseURL);
    await openTennis(page);
    await sheet(page).getByRole("button", { name: "Leave this game" }).click();
    const dialog = page.getByRole("alertdialog", { name: "Leave this game?" });
    await dialog.getByRole("button", { name: "Leave" }).click();
    await expect(toast(page, "You left the game")).toBeVisible();
    expect(server.left).toBe(1);
    expect(server.confirmed).toBe(0);
    await expect(sheet(page).getByRole("button", { name: "Ask to join" })).toBeVisible();
  });

  test("says why when the spot cannot be confirmed", async ({ page, baseURL }) => {
    const server = await setUpPlayer(page, baseURL, { refuse: "game-cancelled" });
    await openTennis(page);
    await sheet(page).getByRole("button", { name: "Confirm your spot" }).click();
    await expect(toast(page, "This game was cancelled.")).toBeVisible();
    expect(server.confirmed).toBe(0);

    server.refuse = "fail";
    await sheet(page).getByRole("button", { name: "Confirm your spot" }).click();
    await expect(toast(page, "Your spot could not be confirmed. Try again.")).toBeVisible();
    await expect(sheet(page).getByRole("button", { name: "Confirm your spot" })).toBeEnabled();
  });

  test.describe("in a Romanian browser", () => {
    test.use({ locale: "ro-RO" });

    test("asks in Romanian", async ({ page, baseURL }) => {
      await setUpPlayer(page, baseURL);
      await page.goto("/games?view=list");
      const cardRo = page.getByRole("button", { name: /^Tennis doubles la Terenuri tenis Clujana/ });
      await expect(cardRo).toContainText("Confirmă");
      await cardRo.click();
      const s = sheet(page);
      await expect(s.getByText("Locul tău e păstrat de data trecută.")).toBeVisible();
      await expectLayoutOk(page, { within: SHEET });
      await s.getByRole("button", { name: "Confirmă-ți locul" }).click();
      await expect(toast(page, "Confirmat. Ești în joc.")).toBeVisible();
    });
  });
});
