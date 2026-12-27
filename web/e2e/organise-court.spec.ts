import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import {
  booking,
  day,
  expectAccessible,
  opened,
  problem,
  setUpCourts,
  sheet,
  time,
  type Booking,
  type Server,
} from "./court-fixtures";

/*
 * Booking the court while organising a game (COURTAL-277): the venue's free times in the form, a time somebody else
 * just took, organising without booking or on a court booked before, and what happens to the court when the game
 * moves or is cancelled. The venue's calendar is a stand-in (court-fixtures.ts), and so are the games here.
 */

const GAME_ID = "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a";
const ME_ID = "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63";
const ORGANISE = "/?sheet=organise:have:tennis:enjoy";

type Input = Record<string, unknown> & {
  day: string;
  startTime: string;
  lengthMinutes: number;
  courtBooking?: { action: string; idempotencyKey?: string; bookingId?: string };
};
type Games = {
  posts: Input[];
  saves: Input[];
  cancels: string[];
  refuse: string | null;
  court: Booking | null;
};

const player = {
  userId: ME_ID,
  firstName: "Iarina",
  initial: "I",
  organiser: true,
  guest: false,
};

/** One singles game; `startsAt` on Saturday 12 December at 19:00 unless it was moved. */
function gameOf(games: Games, startsAt: string, lengthMinutes: number) {
  const endsAt = new Date(Date.parse(startsAt) + lengthMinutes * 60_000).toISOString();
  const { court } = games;
  return {
    id: GAME_ID,
    code: "7KQ2WD",
    status: "scheduled",
    title: "Tennis singles",
    sportId: "tennis",
    formatId: "singles",
    positionsEnabled: false,
    levelId: "int",
    cityId: "cluj",
    venue: { id: "enjoy", name: "Clubul de Tenis „Enjoy”" },
    court: "have",
    startsAt,
    endsAt,
    lengthMinutes,
    spotsOpen: 1,
    ...(court
      ? {
          courtBooking: {
            bookingId: court.id,
            courtName: court.courtName,
            startsAt: court.startsAt,
            endsAt: court.endsAt,
          },
        }
      : {}),
  };
}

async function setUp(
  page: Page,
  baseURL: string | undefined,
  {
    bookings = [],
    taken = [],
    gameHas = null,
  }: { bookings?: Booking[]; taken?: string[]; gameHas?: Booking | null } = {},
): Promise<Games & { courts: Server }> {
  const courts = await setUpCourts(page, baseURL, bookings, taken);
  const games: Games = { posts: [], saves: [], cancels: [], refuse: null, court: gameHas };
  let startsAt = "2026-12-12T17:00:00Z";
  let length = 60;
  const full = () => ({
    ...gameOf(games, startsAt, length),
    inviteLink: "https://courtal.ro/g/7KQ2WD",
    candidateDays: [],
    timeWindowIds: [],
    repeat: "once",
    openToEveryone: false,
    publicPositionIds: [],
    linkJoin: "instant",
    roster: [{ positionId: null, total: 2, filled: 1, players: [player] }],
    createdAt: "2026-12-08T10:00:00Z",
  });
  const summary = {
    ...player,
    membershipId: "00000001-2222-4222-8222-222222222222",
    level: null,
    levelId: "int",
  };
  const detail = () => ({
    ...gameOf(games, startsAt, length),
    openPositions: [{ positionId: null, open: 1 }],
    organiser: { ...summary, gamesPlayed: 12, positionId: null },
    players: [{ ...summary, gamesPlayed: 12, positionId: null }],
    myStatus: "organiser",
    openToEveryone: false,
    requests: [],
  });
  await page.route("**/api/v1/me/played-with", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/v1/venue-pins?*", (route) =>
    route.fulfill({ json: { items: [], truncated: false } }),
  );
  await page.route("**/api/v1/games", (route) => {
    const body = route.request().postDataJSON() as Input;
    games.posts.push(body);
    if (games.refuse) return problem(route, games.refuse);
    startsAt = new Date(`${body.day}T${body.startTime}:00+02:00`).toISOString();
    length = body.lengthMinutes;
    const of = body.courtBooking;
    if (of?.action === "book")
      games.court = booking("77", startsAt, { lengthMinutes: length, gameId: GAME_ID });
    if (of?.action === "use") games.court = courts.bookings.find((b) => b.id === of.bookingId)!;
    return route.fulfill({ status: 201, json: full() });
  });
  await page.route(`**/api/v1/games/${GAME_ID}`, (route) => {
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON() as Input;
      games.saves.push(body);
      startsAt = new Date(`${body.day}T${body.startTime}:00+02:00`).toISOString();
      length = body.lengthMinutes;
      if (body.courtBooking?.action === "move")
        games.court = { ...booking("01", startsAt, { lengthMinutes: length }), id: games.court!.id };
      else if (body.courtBooking) games.court = null;
    }
    return route.fulfill({ json: full() });
  });
  await page.route(`**/api/v1/games/${GAME_ID}/detail`, (route) => route.fulfill({ json: detail() }));
  await page.route(`**/api/v1/games/${GAME_ID}/cost-split`, (route) =>
    route.fulfill({
      json: {
        priceRon: null,
        method: null,
        paymentDetails: null,
        filledSpots: 1,
        shareRon: null,
        requestsSentAt: null,
        players: [],
      },
    }),
  );
  await page.route(`**/api/v1/games/${GAME_ID}/invite-message?*`, (route) =>
    route.fulfill({ json: { language: "en", text: "Hi", link: "https://courtal.ro/g/7KQ2WD" } }),
  );
  await page.route(
    (url) => url.pathname === `/api/v1/games/${GAME_ID}/cancel`,
    (route) => {
      games.cancels.push(new URL(route.request().url()).search);
      return route.fulfill({ json: { ...full(), status: "cancelled" } });
    },
  );
  return Object.assign(games, { courts });
}

const form = (page: Page, name = "organise") => sheet(page, name);
const group = (page: Page, name: string, of = "organise") =>
  form(page, of).getByRole("group", { name, exact: true });

test("books the court with the game", async ({ page, baseURL }) => {
  const games = await setUp(page, baseURL, { taken: ["2026-12-11T17:00:00Z"] });
  await page.goto(ORGANISE);
  await opened(page, "organise");
  const f = form(page);
  await expect(f.getByRole("switch", { name: /Book the court too/ })).toBeChecked();
  await expect(f.getByRole("button", { name: "Create game" })).toBeVisible();

  await day(page, "Friday 11 December").click();
  // The venue's own times, for as long as the game: 90 minutes from 18:00 run into the taken hour.
  await expect(time(page, "18:00")).toBeDisabled();
  await group(page, "Start").getByRole("radio", { name: "60 min" }).click();
  await expect(time(page, "18:00")).toBeEnabled();
  await expect(time(page, "19:00")).toBeDisabled();
  await time(page, "18:00").click();
  await expect(time(page, "18:00")).toHaveAttribute("aria-pressed", "true");
  await expectAccessible(page, "organise");

  await f.getByRole("button", { name: "Create and book for 130 RON" }).click();
  await expect(page.getByText("Game created and court booked.")).toBeVisible();
  await opened(page, "share");
  expect(games.posts).toHaveLength(1);
  expect(games.posts[0]).toMatchObject({
    venueId: "enjoy",
    day: "2026-12-11",
    startTime: "18:00",
    lengthMinutes: 60,
    courtBooking: { action: "book", priceRon: 130 },
  });
  expect(games.posts[0].courtBooking!.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
});

test("asks for a free time", async ({ page, baseURL }) => {
  const games = await setUp(page, baseURL);
  await page.goto(ORGANISE);
  await opened(page, "organise");
  await day(page, "Friday 11 December").click();
  await time(page, "19:00").click();
  // The same start is taken on the next day, so it has to be picked again.
  games.courts.taken.push("2026-12-12T17:00:00Z");
  await day(page, "Saturday 12 December").click();
  await expect(time(page, "19:00")).toBeDisabled();
  await form(page).getByRole("button", { name: "Create game" }).click();
  await expect(form(page).getByText("Pick a free time.")).toBeVisible();
  expect(games.posts).toHaveLength(0);
});

test("says when a time was just taken, and makes no game", async ({ page, baseURL }) => {
  const games = await setUp(page, baseURL);
  await page.goto(ORGANISE);
  await opened(page, "organise");
  await day(page, "Friday 11 December").click();
  await time(page, "19:00").click();
  games.refuse = "slot-taken";
  games.courts.taken.push("2026-12-11T17:00:00Z");
  await form(page).getByRole("button", { name: "Create and book for 195 RON" }).click();
  await expect(form(page).getByText("Someone just took that time. These are still free.")).toBeVisible();
  await expect(time(page, "19:00")).toBeDisabled();

  games.refuse = null;
  await time(page, "20:00").click();
  await expect(form(page).getByText("Someone just took that time.")).toHaveCount(0);
  await form(page).getByRole("button", { name: "Create and book for 195 RON" }).click();
  await opened(page, "share");
  expect(games.posts[1].courtBooking!.idempotencyKey).not.toBe(games.posts[0].courtBooking!.idempotencyKey);
});

test("organises without booking, for a court you already have", async ({ page, baseURL }) => {
  const games = await setUp(page, baseURL);
  await page.goto(ORGANISE);
  await opened(page, "organise");
  await form(page)
    .getByRole("switch", { name: /Book the court too/ })
    .click();
  await day(page, "Friday 11 December").click();
  // Every hour again, without prices.
  await group(page, "Start").getByRole("button", { name: "06:00" }).click();
  await form(page).getByRole("button", { name: "Create game" }).click();
  await opened(page, "share");
  expect(games.posts[0]).toMatchObject({ venueId: "enjoy", startTime: "06:00" });
  expect(games.posts[0]).not.toHaveProperty("courtBooking");
});

test("organises a game on a court you booked before", async ({ page, baseURL }) => {
  const mine = booking("01", "2026-12-12T17:00:00Z", { lengthMinutes: 90 });
  const games = await setUp(page, baseURL, { bookings: [mine] });
  await page.goto(`/games?sheet=booking:${mine.id}`);
  await opened(page, "booking");
  await sheet(page, "booking").getByRole("button", { name: "Organise a game on it" }).click();
  await opened(page, "organise");
  const f = form(page);
  await expect(f.getByText("The game is on the court you booked, Teren 1")).toBeVisible();
  await expect(f.getByRole("button", { name: "Saturday 12 Dec, 19:00-20:30" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expectLayoutOk(page, { within: 'dialog[data-sheet="organise"]' });
  await f.getByRole("button", { name: "Create game" }).click();
  await opened(page, "share");
  expect(games.posts[0]).toMatchObject({
    day: "2026-12-12",
    startTime: "19:00",
    lengthMinutes: 90,
    courtBooking: { action: "use", bookingId: mine.id },
  });
});

test.describe("a game with a court", () => {
  const COURT = booking("01", "2026-12-12T17:00:00Z", { gameId: GAME_ID });
  const start = (page: Page, baseURL: string | undefined) =>
    setUp(page, baseURL, { bookings: [COURT], gameHas: COURT });

  async function edit(page: Page) {
    await page.goto(`/games?sheet=game:${GAME_ID}`);
    await opened(page, "game");
    await sheet(page, "game").getByRole("button", { name: "Edit game" }).click();
    await opened(page, "edit");
  }

  test("shows it, and the organiser opens the booking", async ({ page, baseURL }) => {
    await start(page, baseURL);
    await page.goto(`/games?sheet=game:${GAME_ID}`);
    await opened(page, "game");
    await expectAccessible(page, "game");
    await sheet(page, "game").getByRole("button", { name: "Court booked, Teren 1" }).click();
    await opened(page, "booking");
    await expect(sheet(page, "booking").getByRole("button", { name: "Open the game" })).toBeVisible();
  });

  test("says when the venue moved the court", async ({ page, baseURL }) => {
    const moved = booking("01", "2026-12-12T18:00:00Z", { gameId: GAME_ID });
    await setUp(page, baseURL, { bookings: [moved], gameHas: moved });
    await page.goto(`/games?sheet=game:${GAME_ID}`);
    await opened(page, "game");
    await expect(
      sheet(page, "game").getByText(
        "The court is now booked for Saturday 12 Dec, 20:00-21:00. Edit the game to match it.",
      ),
    ).toBeVisible();
  });

  test("an edit that moves nothing leaves the court alone", async ({ page, baseURL }) => {
    const games = await start(page, baseURL);
    await edit(page);
    await form(page, "edit").getByRole("textbox", { name: "Notes for players" }).fill("Bring balls");
    await form(page, "edit").getByRole("button", { name: "Save changes" }).click();
    await expect.poll(() => games.saves.length).toBe(1);
    expect(games.saves[0]).not.toHaveProperty("courtBooking");
  });

  test("moves the court with the game", async ({ page, baseURL }) => {
    const games = await start(page, baseURL);
    await edit(page);
    const f = form(page, "edit");
    await expect(f.getByRole("switch", { name: /Move the court too/ })).toBeChecked();
    await time(page, "20:00").click();
    await f.getByRole("button", { name: "Save and move for 130 RON" }).click();
    await expect.poll(() => games.saves.length).toBe(1);
    expect(games.saves[0]).toMatchObject({
      startTime: "20:00",
      courtBooking: { action: "move", priceRon: 130 },
    });
  });

  test("asks what happens to the court when the game goes without it", async ({ page, baseURL }) => {
    const games = await start(page, baseURL);
    await edit(page);
    const f = form(page, "edit");
    await f.getByRole("switch", { name: /Move the court too/ }).click();
    // Still where the court is: nothing to ask.
    await expect(f.getByText("The court you booked")).toHaveCount(0);
    await group(page, "Start", "edit").getByRole("button", { name: "21:00" }).click();
    const choice = f.getByRole("radiogroup", { name: "The court you booked" });
    await expect(choice.getByRole("radio", { name: "Keep it" })).toBeChecked();
    await expect(f.getByText("Teren 1, Saturday 12 Dec, 19:00-20:00")).toBeVisible();
    await expectAccessible(page, "edit");
    await choice.getByRole("radio", { name: "Cancel it" }).click();
    await f.getByRole("button", { name: "Save changes" }).click();
    await expect.poll(() => games.saves.length).toBe(1);
    expect(games.saves[0]).toMatchObject({ startTime: "21:00", courtBooking: { action: "cancel" } });
  });

  test("cancelling the game cancels the court too", async ({ page, baseURL }) => {
    const games = await start(page, baseURL);
    await page.goto(`/games?sheet=game:${GAME_ID}`);
    await opened(page, "game");
    await sheet(page, "game").getByRole("button", { name: "Cancel game" }).click();
    const ask = page.getByRole("alertdialog", { name: "Cancel this game?" });
    const box = ask.getByRole("checkbox", { name: "Cancel the court too" });
    await expect(box).toBeChecked();
    await expectLayoutOk(page, { within: 'dialog[role="alertdialog"][open]' });
    await ask.getByRole("button", { name: "Cancel game" }).click();
    await expect.poll(() => games.cancels).toEqual(["?cancelCourt=true"]);
  });

  test("cancelling the game can keep the court", async ({ page, baseURL }) => {
    const games = await start(page, baseURL);
    await page.goto(`/games?sheet=game:${GAME_ID}`);
    await opened(page, "game");
    await sheet(page, "game").getByRole("button", { name: "Cancel game" }).click();
    const ask = page.getByRole("alertdialog", { name: "Cancel this game?" });
    const box = ask.getByRole("checkbox", { name: "Cancel the court too" });
    // Temporary: where it stops on GitHub.
    page.on("console", (m) => console.log("page:", m.type(), m.text().slice(0, 300)));
    page.on("pageerror", (e) => console.log("pageerror:", String(e).slice(0, 300)));
    await expect(box).toBeChecked();
    console.log("step: before the click");
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Debugger.enable");
    cdp.on("Debugger.paused", ({ callFrames }) => {
      console.log(
        "stack:",
        callFrames
          .slice(0, 25)
          .map((f) => `${f.functionName}@${f.url.split("/").at(-1)}:${f.location.lineNumber}:${f.location.columnNumber}`)
          .join(" < "),
      );
      const top = callFrames[0];
      void cdp
        .send("Debugger.getScriptSource", { scriptId: top.location.scriptId })
        .then(({ scriptSource }) => {
          const line = scriptSource.split("\n")[top.location.lineNumber];
          const at = top.location.columnNumber ?? 0;
          console.log("source:", line.slice(Math.max(0, at - 500), at + 300));
        })
        .then(() => cdp.send("Debugger.resume"));
    });
    for (const after of [3000, 4000, 5000]) setTimeout(() => void cdp.send("Debugger.pause"), after);
    await ask.getByText("Cancel the court too").click({ timeout: 5000 });
    console.log("step: clicked");
    await expect(box).not.toBeChecked();
    console.log("step: unticked");
    await ask.getByRole("button", { name: "Cancel game" }).click();
    await expect.poll(() => games.cancels).toEqual([""]);
  });

  test("too late to cancel the court: it stays booked", async ({ page, baseURL }) => {
    const late = booking("01", "2026-12-10T15:00:00Z", { gameId: GAME_ID });
    const games = await setUp(page, baseURL, { bookings: [late], gameHas: late });
    await page.goto(`/games?sheet=game:${GAME_ID}`);
    await opened(page, "game");
    await sheet(page, "game").getByRole("button", { name: "Cancel game" }).click();
    const ask = page.getByRole("alertdialog", { name: "Cancel this game?" });
    await expect(ask).toContainText("The court stays booked. It is too late to cancel it here");
    await expect(ask.getByRole("checkbox")).toHaveCount(0);
    await ask.getByRole("button", { name: "Cancel game" }).click();
    await expect.poll(() => games.cancels).toEqual([""]);
  });
});
