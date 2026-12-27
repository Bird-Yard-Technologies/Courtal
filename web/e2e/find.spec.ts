import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page, Request, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import { fingerDrag, fingerDragThenSecondFinger, fingerHoldAndDrag } from "./find-touch";
import { IN_BRASOV, IN_CLUJ, setUpPlaces, shareLocation } from "./location-fixtures";
import { setUpLevels, type LevelServer } from "./level-fixtures";

/*
 * The Find a match sheet (COURTAL-83). Sending goes to the Prism mock server, which checks the body against
 * the contract; what Home shows afterwards is tested in requests.spec.ts. The tests answer /me (a tennis player with a level of 4.6, and none in the other sports)
 * and the request being edited themselves. The test browsers refuse the device's location unless a test
 * shares it. The time is fixed at Thursday 10 December 2026, 15:00 in Cluj, so the week runs from
 * Thursday 10 to Wednesday 16. Until sign-in exists on the website (COURTAL-54 and 55), the tests set the
 * session cookie.
 */

const ME = {
  id: "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63",
  email: "iarina@example.com",
  firstName: "Iarina",
  lastName: null,
  cityId: "cluj",
  mainSport: "tennis",
  language: "en",
  avatarUrl: null,
  sports: [{ sportId: "tennis", levelId: "adv", level: 4.6, preferredPositionId: null }],
  signInMethods: ["email"],
  createdAt: "2026-11-01T10:00:00Z",
};

const REQUEST_ID = "5d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const EDITED = {
  id: REQUEST_ID,
  status: "open",
  sportId: "padel",
  // The player's level for the sport: a request has none of its own (decision D7).
  level: null,
  cityId: "cluj",
  distanceKm: 10,
  // Where the device was when it was sent. Opening it asks for the device's location again (decision D7).
  near: { lat: 46.7712, lng: 23.6236 },
  days: ["2026-12-09", "2026-12-11", "2026-12-13"],
  perDay: true,
  timeWindowIds: [],
  hoursByDay: [
    { day: "2026-12-09", hours: [10] },
    { day: "2026-12-11", hours: [18, 19] },
    { day: "2026-12-13", hours: [9] },
  ],
  matchCount: 0,
  createdAt: "2026-12-08T10:00:00Z",
  updatedAt: "2026-12-08T10:00:00Z",
};

const sheet = (page: Page) => page.locator('dialog[data-sheet="find"]');
const sendButton = (page: Page) => sheet(page).getByRole("button", { name: "Send request" });
const days = (page: Page) => sheet(page).getByRole("group", { name: "Days you can play" });
const grid = (page: Page) => sheet(page).getByRole("group", { name: "Hours you can play" });
const cell = (page: Page, day: string, from: number) =>
  grid(page).getByRole("button", {
    name: `${day}, ${String(from).padStart(2, "0")}:00-${String(from + 1).padStart(2, "0")}:00`,
  });
const perDay = (page: Page) => sheet(page).getByRole("switch", { name: "Different times per day" });
/** The controls of a part of the form: disabled while the part is greyed out (guided-forms.spec.ts). */
const part = (page: Page, name: string) =>
  sheet(page).getByRole("group", { name, exact: true }).locator(":scope > fieldset");

async function setUp(page: Page, baseURL: string | undefined) {
  await page.context().addCookies([{ name: "courtal_session", value: "e2e", url: baseURL! }]);
  await page.clock.setFixedTime(new Date("2026-12-10T13:00:00Z"));
  await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: ME }));
  await page.route(`**/api/v1/me/match-requests/${REQUEST_ID}`, (route: Route) =>
    route.request().method() === "GET" ? route.fulfill({ json: EDITED }) : route.fallback(),
  );
}

async function openFind(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Find a match" }).click();
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
  await expect(page).toHaveURL(/\?sheet=find$/);
  // The sport, the city and whether there is a level come from /me: the form is busy until it has loaded.
  await expect(sheet(page).locator("[aria-busy]")).toHaveCount(0);
  await expect(sheet(page).getByRole("button", { name: "Tennis", pressed: true })).toBeVisible();
}

/** /me for a player with no level in any sport: what they set before the surveys does not count (D24). */
const UNLEVELED = {
  ...ME,
  sports: [{ sportId: "tennis", levelId: "adv", level: null, preferredPositionId: null }],
};
const offer = (page: Page, sport = "tennis") =>
  sheet(page).getByRole("group", { name: `You have no ${sport} level yet` });

/** Picks a day and a time, the least a request needs. */
async function pickSaturdayEvening(page: Page) {
  await days(page).getByRole("button", { name: "Saturday 12 December" }).click();
  await sheet(page)
    .getByRole("button", { name: /^Evening/ })
    .click();
}

/** Counts how often the page asks for the device's location. */
async function countLocationAsks(page: Page) {
  await page.addInitScript(() => {
    const geolocation = navigator.geolocation;
    const ask = geolocation.getCurrentPosition.bind(geolocation);
    const counter = window as unknown as { locationAsks: number };
    counter.locationAsks = 0;
    geolocation.getCurrentPosition = (...args: Parameters<typeof ask>) => {
      counter.locationAsks += 1;
      ask(...args);
    };
  });
  return () => page.evaluate(() => (window as unknown as { locationAsks: number }).locationAsks);
}

/** "Finding your match", which Home shows once a request is sent or saved (COURTAL-84). */
const searching = (page: Page) => page.getByRole("heading", { name: "Finding your match" });

/**
 * Opens the sheet again after a request was sent, without loading the page again: back to Home with the
 * Home tab, since sending leaves the request's results on screen.
 */
async function openFindAgain(page: Page) {
  await expect(sheet(page)).toHaveCount(0);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Home" }).click();
  await page.getByRole("button", { name: "Find a match" }).click();
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
}

/** Opens a sheet as a link inside the app would: a new history entry, without loading the page again. */
async function openInPage(page: Page, entry: string) {
  await page.evaluate((entry) => {
    window.history.pushState(null, "", `?sheet=${entry}`);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, entry);
}

async function sendAndReadBody(page: Page, method = "POST") {
  const request = page.waitForRequest(
    (r: Request) => r.url().includes("/api/v1/me/match-requests") && r.method() === method,
  );
  await sendButton(page).click();
  return (await request).postDataJSON() as Record<string, unknown>;
}

/** The middle of an element, in the page's coordinates. */
async function centre(locator: Locator) {
  await locator.scrollIntoViewIfNeeded();
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** How far the sheet's content is scrolled. */
const sheetScroll = (page: Page) =>
  grid(page).evaluate((el) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (getComputedStyle(p).overflowY === "auto") return p.scrollTop;
    }
    return 0;
  });

/** Waits for the sheet to stop moving: a finger's scroll coasts on for a moment after it lifts. */
async function scrollSettled(page: Page) {
  let last = -1;
  await expect
    .poll(async () => {
      const now = await sheetScroll(page);
      const still = now === last;
      last = now;
      return still;
    })
    .toBe(true);
}

const pressed = (locator: Locator) => expect(locator).toHaveAttribute("aria-pressed", "true");
const notPressed = (locator: Locator) => expect(locator).toHaveAttribute("aria-pressed", "false");

test.describe("Find a match", () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await setUp(page, baseURL);
  });

  test("sends the request in screenshot 05-find, with time windows", async ({ page }) => {
    await shareLocation(page, IN_CLUJ);
    await openFind(page);
    const s = sheet(page);
    await expect(s.getByRole("heading", { name: "Find a match" })).toBeVisible();
    await expect(s.getByText("Players and courts in this city")).toBeVisible();
    // No level to pick: matching uses the player's own (decision D7). They have one, so no survey offer.
    await expect(s.getByRole("radiogroup", { name: "Level" })).toHaveCount(0);
    await expect(s.getByRole("button", { name: "Take the survey" })).toHaveCount(0);
    await expect(s.getByRole("radio", { name: "5 km" })).toHaveAttribute("aria-checked", "true");
    await expect(s.getByRole("button", { name: /^Anytime/ })).toHaveAccessibleName(
      "Anytime No restrictions, any hour",
    );
    await expect(part(page, "Times")).toHaveAttribute("disabled", "");

    await days(page).getByRole("button", { name: "Saturday 12 December" }).click();
    await days(page).getByRole("button", { name: "Monday 14 December" }).click();
    await expect(part(page, "Times")).not.toHaveAttribute("disabled");
    await expect(part(page, "Distance")).toHaveAttribute("disabled", "");
    await s.getByRole("button", { name: /^Evening/ }).click();
    await s.getByRole("button", { name: /^Morning/ }).click();
    await s.getByRole("radio", { name: "10 km" }).click();
    await expect(sendButton(page)).toBeEnabled();

    const body = await sendAndReadBody(page);
    expect(body).toEqual({
      sportId: "tennis",
      cityId: "cluj",
      distanceKm: 10,
      near: { lat: IN_CLUJ.latitude, lng: IN_CLUJ.longitude },
      days: ["2026-12-12", "2026-12-14"],
      perDay: false,
      timeWindowIds: ["morning", "evening"],
      hoursByDay: [],
    });
    await expect(searching(page)).toBeVisible();
    await expect(sheet(page)).toHaveCount(0);
    // Home shows the search, then the request's results (COURTAL-84, requests.spec.ts).
    await expect(page).toHaveURL(/\/\?request=[0-9a-f-]{36}$/);

    // The next request starts empty again.
    await openFind(page);
    await expect(days(page).getByRole("button", { pressed: true })).toHaveCount(0);
    await expect(part(page, "Times")).toHaveAttribute("disabled", "");
  });

  test('"Every day" picks the week and becomes "Clear"; Anytime goes on its own', async ({ page }) => {
    await openFind(page);
    const s = sheet(page);
    await s.getByRole("button", { name: "Every day" }).click();
    await expect(days(page).getByRole("button", { pressed: true })).toHaveCount(7);
    await s.getByRole("button", { name: "Clear" }).click();
    await expect(days(page).getByRole("button", { pressed: true })).toHaveCount(0);
    await expect(s.getByRole("button", { name: "Every day" })).toBeVisible();

    // Times waits for a day (guided-forms.spec.ts).
    await s.getByRole("button", { name: "Every day" }).click();
    await s.getByRole("button", { name: /^Midday/ }).click();
    await s.getByRole("button", { name: /^Anytime/ }).click();
    await pressed(s.getByRole("button", { name: /^Anytime/ }));
    await notPressed(s.getByRole("button", { name: /^Midday/ }));
    await s.getByRole("button", { name: /^Afternoon/ }).click();
    await notPressed(s.getByRole("button", { name: /^Anytime/ }));
  });

  test("sends hours per day, picked with taps, a day header and a mouse drag", async ({ page }) => {
    await shareLocation(page, IN_CLUJ);
    await openFind(page);
    const s = sheet(page);
    await perDay(page).click();
    await expect(s.getByText("Pick your days first, then mark the hours for each one.")).toBeVisible();

    await days(page).getByRole("button", { name: "Thursday 10 December" }).click();
    await days(page).getByRole("button", { name: "Saturday 12 December" }).click();
    await expect(
      s.getByText("Tap or drag across the hours you can play. Tap a day to select all of it."),
    ).toBeVisible();
    await expect(part(page, "Distance")).toHaveAttribute("disabled", "");

    // A tap picks an hour, a second tap unpicks it.
    await cell(page, "Thursday 10 December", 8).click();
    await pressed(cell(page, "Thursday 10 December", 8));
    await cell(page, "Thursday 10 December", 8).click();
    await notPressed(cell(page, "Thursday 10 December", 8));

    // A tap on the day picks all of it.
    await s.getByRole("button", { name: "All of Thursday 10 December" }).click();
    await pressed(s.getByRole("button", { name: "All of Thursday 10 December" }));
    await pressed(cell(page, "Thursday 10 December", 22));

    // A mouse drag down Saturday from 18:00 to 21:00. The hours are put mid-sheet first, so that reading
    // where the second one is does not scroll the first away.
    await cell(page, "Saturday 12 December", 20).evaluate((el) =>
      el.scrollIntoView({ block: "center", behavior: "instant" }),
    );
    const from = await centre(cell(page, "Saturday 12 December", 18));
    const to = await centre(cell(page, "Saturday 12 December", 21));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x, (from.y + to.y) / 2, { steps: 4 });
    await page.mouse.move(to.x, to.y, { steps: 4 });
    await page.mouse.up();
    for (const hour of [18, 19, 20, 21]) await pressed(cell(page, "Saturday 12 December", hour));
    await notPressed(cell(page, "Saturday 12 December", 17));
    await notPressed(cell(page, "Saturday 12 December", 22));

    // Dragging again from a picked hour unpicks.
    const back = await centre(cell(page, "Saturday 12 December", 21));
    const up = await centre(cell(page, "Saturday 12 December", 20));
    await page.mouse.move(back.x, back.y);
    await page.mouse.down();
    await page.mouse.move(up.x, up.y, { steps: 4 });
    await page.mouse.up();
    await notPressed(cell(page, "Saturday 12 December", 21));
    await notPressed(cell(page, "Saturday 12 December", 20));
    await pressed(cell(page, "Saturday 12 December", 19));

    await expect(sendButton(page)).toBeEnabled();
    const body = await sendAndReadBody(page);
    expect(body).toMatchObject({
      days: ["2026-12-10", "2026-12-12"],
      perDay: true,
      timeWindowIds: [],
      hoursByDay: [
        { day: "2026-12-10", hours: [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22] },
        { day: "2026-12-12", hours: [18, 19] },
      ],
    });
    await expect(searching(page)).toBeVisible();
  });

  test("the grid starts from the chosen tiles and works with the keyboard", async ({ page }) => {
    await openFind(page);
    await days(page).getByRole("button", { name: "Friday 11 December" }).click();
    await sheet(page)
      .getByRole("button", { name: /^Evening/ })
      .click();
    await perDay(page).click();
    for (const hour of [19, 20, 21, 22]) await pressed(cell(page, "Friday 11 December", hour));
    await notPressed(cell(page, "Friday 11 December", 18));

    await cell(page, "Friday 11 December", 18).focus();
    await page.keyboard.press("Enter");
    await pressed(cell(page, "Friday 11 December", 18));
    await page.keyboard.press("Space");
    await notPressed(cell(page, "Friday 11 December", 18));
  });

  test("a finger drags sideways or holds to pick, and scrolls when it drags up or down", async ({
    page,
    browserName,
    hasTouch,
  }) => {
    test.skip(!hasTouch, "Phones only: the desktop has no touch screen.");
    // With Distance under the grid, the sheet has room to scroll.
    await shareLocation(page, IN_CLUJ);
    await openFind(page);
    await days(page).getByRole("button", { name: "Thursday 10 December" }).click();
    await days(page).getByRole("button", { name: "Friday 11 December" }).click();
    await perDay(page).click();

    // Sideways from Thursday 18:00 into Friday, then down to 20:00: a rectangle, as in Photos.
    const start = await centre(cell(page, "Thursday 10 December", 18));
    const side = await centre(cell(page, "Friday 11 December", 18));
    const end = await centre(cell(page, "Friday 11 December", 20));
    await fingerDrag(page, browserName, [start, { x: (start.x + side.x) / 2, y: start.y }, side, end]);
    for (const day of ["Thursday 10 December", "Friday 11 December"]) {
      for (const hour of [18, 19, 20]) await pressed(cell(page, day, hour));
    }
    await notPressed(cell(page, "Thursday 10 December", 21));

    // Holding a cell, then dragging down, picks a column.
    const hold = await centre(cell(page, "Thursday 10 December", 9));
    const below = await centre(cell(page, "Thursday 10 December", 11));
    await fingerHoldAndDrag(page, browserName, hold, below);
    for (const hour of [9, 10, 11]) await pressed(cell(page, "Thursday 10 December", hour));

    // Dragging straight up scrolls the sheet and picks nothing.
    const before = await sheetScroll(page);
    const from = await centre(cell(page, "Friday 11 December", 14));
    await fingerDrag(page, browserName, [
      from,
      { x: from.x, y: from.y - 40 },
      { x: from.x, y: from.y - 120 },
    ]);
    // The browser scrolls a touch on its own thread: the new position shows a moment after the finger lifts.
    await expect.poll(() => sheetScroll(page)).toBeGreaterThan(before + 60);
    await notPressed(cell(page, "Friday 11 December", 14));
    await notPressed(cell(page, "Friday 11 December", 13));

    // A tap still picks one hour.
    await cell(page, "Friday 11 December", 12).tap();
    await pressed(cell(page, "Friday 11 December", 12));
  });

  test("a finger between two cells scrolls and picks as on the nearest cell", async ({
    page,
    browserName,
    hasTouch,
  }) => {
    test.skip(!hasTouch, "Phones only: the desktop has no touch screen.");
    await openFind(page);
    await days(page).getByRole("button", { name: "Thursday 10 December" }).click();
    await days(page).getByRole("button", { name: "Friday 11 December" }).click();
    await perDay(page).click();

    // The 4 px between Friday 14:00 and 15:00.
    await cell(page, "Friday 11 December", 14).evaluate((el) => el.scrollIntoView({ block: "center" }));
    const above = (await cell(page, "Friday 11 December", 14).boundingBox())!;
    const below = (await cell(page, "Friday 11 December", 15).boundingBox())!;
    const gap = { x: above.x + above.width / 2, y: (above.y + above.height + below.y) / 2 };
    const landsOn = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.hasAttribute("data-cell"),
      gap,
    );
    expect(landsOn).toBe(false);

    // Up from the gap: the sheet scrolls, as from a cell, and nothing is picked.
    const before = await sheetScroll(page);
    await fingerDrag(page, browserName, [gap, { x: gap.x, y: gap.y - 40 }, { x: gap.x, y: gap.y - 120 }]);
    // The browser scrolls a touch on its own thread: the new position shows a moment after the finger lifts.
    await expect.poll(() => sheetScroll(page)).toBeGreaterThan(before + 60);
    await expect(grid(page).getByRole("button", { pressed: true })).toHaveCount(0);

    // Sideways from a gap, just under Friday 17:00, into Thursday: the drag starts on the nearest cell.
    // In the middle of the sheet, away from the edges where a selecting drag scrolls it.
    await scrollSettled(page);
    await cell(page, "Friday 11 December", 17).evaluate((el) => el.scrollIntoView({ block: "center" }));
    const friday = (await cell(page, "Friday 11 December", 17).boundingBox())!;
    const thursday = await centre(cell(page, "Thursday 10 December", 17));
    const under = { x: friday.x + friday.width / 2, y: friday.y + friday.height + 1 };
    await fingerDrag(page, browserName, [under, { x: (under.x + thursday.x) / 2, y: under.y }, thursday]);
    await pressed(cell(page, "Friday 11 December", 17));
    await pressed(cell(page, "Thursday 10 December", 17));
    await expect(grid(page).getByRole("button", { pressed: true })).toHaveCount(2);
  });

  test("a second finger ends the drag, and the mouse does not carry it on", async ({
    page,
    browserName,
    hasTouch,
  }) => {
    test.skip(!hasTouch, "Phones only: the desktop has no touch screen.");
    await openFind(page);
    await days(page).getByRole("button", { name: "Thursday 10 December" }).click();
    await days(page).getByRole("button", { name: "Friday 11 December" }).click();
    await perDay(page).click();

    const start = await centre(cell(page, "Thursday 10 December", 18));
    const side = await centre(cell(page, "Friday 11 December", 18));
    const other = await centre(cell(page, "Thursday 10 December", 16));
    await fingerDragThenSecondFinger(
      page,
      browserName,
      [start, { x: (start.x + side.x) / 2, y: start.y }, side],
      other,
    );
    await pressed(cell(page, "Thursday 10 December", 18));
    await pressed(cell(page, "Friday 11 December", 18));

    // The drag is over: a pointer that moves across the grid with no button down picks nothing more.
    const later = await centre(cell(page, "Friday 11 December", 20));
    await page.mouse.move(side.x, side.y);
    await page.mouse.move(later.x, later.y, { steps: 4 });
    await expect(grid(page).getByRole("button", { pressed: true })).toHaveCount(2);
  });

  test("opens an open request prefilled and saves the changes", async ({ page }) => {
    await page.goto(`/?sheet=find:${REQUEST_ID}`);
    const s = sheet(page);
    await expect(s).toHaveAttribute("data-state", "open");
    await expect(s.getByRole("button", { name: "Padel", pressed: true })).toBeVisible();
    await expect(perDay(page)).toHaveAttribute("aria-checked", "true");
    // Wednesday 9 has passed, so only Friday and Sunday are left.
    await expect(days(page).getByRole("button", { pressed: true })).toHaveCount(2);
    await pressed(cell(page, "Friday 11 December", 18));
    await pressed(cell(page, "Sunday 13 December", 9));

    await cell(page, "Sunday 13 December", 10).click();
    const body = await sendAndReadBody(page, "PUT");
    expect(body).toMatchObject({
      sportId: "padel",
      distanceKm: 10,
      // The location is asked for again on opening, and refused here: the old place is not sent back.
      near: null,
      days: ["2026-12-11", "2026-12-13"],
      perDay: true,
      hoursByDay: [
        { day: "2026-12-11", hours: [18, 19] },
        { day: "2026-12-13", hours: [9, 10] },
      ],
    });
    await expect(searching(page)).toBeVisible();
    await expect(s).toHaveCount(0);
  });

  test("keeps the form off while a request loads, and shows it as saved each time", async ({ page }) => {
    let answer = Promise.withResolvers<void>();
    await page.route(`**/api/v1/me/match-requests/${REQUEST_ID}`, async (route: Route) => {
      if (route.request().method() !== "GET") return route.fallback();
      await answer.promise;
      await route.fulfill({ json: EDITED });
    });
    await page.goto(`/?sheet=find:${REQUEST_ID}`);
    const s = sheet(page);
    await expect(s).toHaveAttribute("data-state", "open");
    // Until the request arrives the form shows a new request's values: nothing in it can be used.
    await expect(s.locator("[inert]")).toHaveCount(1);
    await expect(sendButton(page)).toBeDisabled();
    answer.resolve();
    await expect(s.locator("[inert]")).toHaveCount(0);
    await pressed(cell(page, "Sunday 13 December", 9));
    await expect(sendButton(page)).toBeEnabled();

    // A change, closed without saving, then the same request opened again.
    await cell(page, "Sunday 13 December", 10).click();
    await page.keyboard.press("Escape");
    await expect(s).toHaveCount(0);
    answer = Promise.withResolvers<void>();
    await openInPage(page, `find:${REQUEST_ID}`);
    await expect(s).toHaveAttribute("data-state", "open");
    // The unsaved change is not offered for sending while the request loads again.
    await expect(s.locator("[inert]")).toHaveCount(1);
    await expect(sendButton(page)).toBeDisabled();
    answer.resolve();
    await expect(s.locator("[inert]")).toHaveCount(0);
    await notPressed(cell(page, "Sunday 13 December", 10));
    await pressed(cell(page, "Sunday 13 December", 9));
  });

  test("closes on a request that was cancelled in the meantime", async ({ page }) => {
    await page.route(`**/api/v1/me/match-requests/${REQUEST_ID}`, (route: Route) =>
      route.request().method() === "PUT"
        ? route.fulfill({
            status: 409,
            contentType: "application/problem+json",
            json: {
              type: "https://courtal.app/problems/match-request-cancelled",
              title: "This request was cancelled",
              status: 409,
              detail: "A cancelled request cannot be changed.",
            },
          })
        : route.fallback(),
    );
    await page.goto(`/?sheet=find:${REQUEST_ID}`);
    const s = sheet(page);
    await pressed(cell(page, "Sunday 13 December", 9));
    await sendButton(page).click();
    await expect(page.getByRole("status")).toHaveText(
      "This request was cancelled, so it can no longer be changed.",
    );
    await expect(s).toHaveCount(0);
  });

  test("says why a request was not sent, and keeps the sheet open to try again", async ({ page }) => {
    let status = 401;
    await page.route("**/api/v1/me/match-requests", (route: Route) =>
      route.request().method() === "POST"
        ? route.fulfill({
            status,
            contentType: "application/problem+json",
            json: { type: "about:blank", title: "Not sent", status },
          })
        : route.fallback(),
    );
    await openFind(page);
    await days(page).getByRole("button", { name: "Saturday 12 December" }).click();
    await sheet(page)
      .getByRole("button", { name: /^Evening/ })
      .click();

    await sendButton(page).click();
    await expect(page.getByRole("status")).toHaveText("Sign in to send a request.");
    await expect(sheet(page)).toHaveAttribute("data-state", "open");

    status = 500;
    await expect(sendButton(page)).toBeEnabled();
    await sendButton(page).click();
    await expect(page.getByRole("status")).toHaveText("The request could not be sent. Try again.");
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
    // What was picked is still there.
    await pressed(days(page).getByRole("button", { name: "Saturday 12 December" }));
    await expect(sendButton(page)).toBeEnabled();
  });

  test("closes with a message when the request to edit is missing or already cancelled", async ({ page }) => {
    let answer: { status: number; json: unknown } = {
      status: 404,
      json: { type: "about:blank", status: 404 },
    };
    await page.route(`**/api/v1/me/match-requests/${REQUEST_ID}`, (route: Route) =>
      route.request().method() === "GET" ? route.fulfill(answer) : route.fallback(),
    );
    await page.goto(`/?sheet=find:${REQUEST_ID}`);
    await expect(page.getByRole("status")).toHaveText("This request could not be opened. Try again.");
    await expect(sheet(page)).toHaveCount(0);

    answer = { status: 200, json: { ...EDITED, status: "cancelled" } };
    await openInPage(page, `find:${REQUEST_ID}`);
    await expect(page.getByRole("status")).toHaveText(
      "This request was cancelled, so it can no longer be changed.",
    );
    await expect(sheet(page)).toHaveCount(0);
  });

  test("starts a new request afresh after editing one, and sends it as new", async ({ page }) => {
    await page.goto(`/?sheet=find:${REQUEST_ID}`);
    const s = sheet(page);
    await expect(s.getByRole("button", { name: "Padel", pressed: true })).toBeVisible();
    // A change, then the sheet closed without saving.
    await cell(page, "Sunday 13 December", 10).click();
    await page.keyboard.press("Escape");
    await expect(s).toHaveCount(0);

    await page.getByRole("button", { name: "Find a match" }).click();
    await expect(s).toHaveAttribute("data-state", "open");
    await expect(page).toHaveURL(/\?sheet=find$/);
    await expect(s.getByRole("button", { name: "Tennis", pressed: true })).toBeVisible();
    await expect(perDay(page)).toHaveAttribute("aria-checked", "false");
    await expect(part(page, "Times")).toHaveAttribute("disabled", "");

    await days(page).getByRole("button", { name: "Saturday 12 December" }).click();
    await s.getByRole("button", { name: /^Evening/ }).click();
    const body = await sendAndReadBody(page, "POST");
    expect(body).toMatchObject({ sportId: "tennis", days: ["2026-12-12"], timeWindowIds: ["evening"] });
    await expect(searching(page)).toBeVisible();
  });

  test.describe("a player with no level for the sport (decision D7)", () => {
    test.beforeEach(async ({ page }) => {
      await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: UNLEVELED }));
    });

    test("is offered the survey first, can skip it and still search", async ({ page }) => {
      await openFind(page);
      const s = sheet(page);
      // Both reasons to take it: trust, and which games match until then.
      await expect(offer(page)).toBeVisible();
      await expect(offer(page)).toContainText("Other players may trust an unleveled player less.");
      await expect(offer(page)).toContainText("Until you take the survey, you only match Beginner games.");
      await expect(offer(page).getByRole("button", { name: "Take the survey" })).toBeVisible();
      await expectLayoutOk(page, { within: "dialog[open]" });
      expect(
        (await new AxeBuilder({ page }).include('dialog[data-sheet="find"]').analyze()).violations,
      ).toEqual([]);

      await offer(page).getByRole("button", { name: "Skip for now" }).click();
      await expect(offer(page)).toHaveCount(0);
      // Still told which games match, with a way to start the survey from there.
      const note = s.getByText("You only match Beginner games until you take the tennis survey.");
      await expect(note).toBeVisible();
      await expect(note.getByRole("button", { name: "Take the survey" })).toBeVisible();
      await expectLayoutOk(page, { within: "dialog[open]" });
      expect(
        (await new AxeBuilder({ page }).include('dialog[data-sheet="find"]').analyze()).violations,
      ).toEqual([]);

      await pickSaturdayEvening(page);
      const body = await sendAndReadBody(page);
      expect(body).toMatchObject({ sportId: "tennis", days: ["2026-12-12"], timeWindowIds: ["evening"] });
      expect(body).not.toHaveProperty("levelId");
      // The results say it again (requests.spec.ts).
      await expect(searching(page)).toBeVisible();
      await expect(s).toHaveCount(0);

      // Skipping is not remembered: the survey is offered again the next time.
      await openFind(page);
      await expect(offer(page)).toBeVisible();
    });

    test("can search without answering the offer at all", async ({ page }) => {
      await openFind(page);
      await expect(offer(page)).toBeVisible();
      await pickSaturdayEvening(page);
      await expect(sendButton(page)).toBeEnabled();
      await sendAndReadBody(page);
      await expect(searching(page)).toBeVisible();
    });

    test("follows the sport: offered for each sport without a level, with its name", async ({ page }) => {
      await openFind(page);
      await offer(page).getByRole("button", { name: "Skip for now" }).click();
      // Skipping tennis says nothing about padel.
      await sheet(page).getByRole("button", { name: "Padel" }).click();
      await expect(offer(page, "padel")).toBeVisible();
      await sheet(page).getByRole("button", { name: "Tennis" }).click();
      await expect(offer(page)).toHaveCount(0);
      await expect(
        sheet(page).getByText("You only match Beginner games until you take the tennis survey."),
      ).toBeVisible();
    });

    test("takes the survey from the offer, and comes back with a level and no offer", async ({ page }) => {
      const server: LevelServer = {
        me: { sports: structuredClone(UNLEVELED.sports) },
        levels: [],
        failWrites: false,
        failSurvey: false,
      };
      await setUpLevels(page, server, () => {});
      await openFind(page);
      // What is already picked stays while the survey is open on top.
      await pickSaturdayEvening(page);
      await offer(page).getByRole("button", { name: "Take the survey" }).click();

      const survey = page.locator('dialog[data-sheet="level"]');
      await expect(survey).toHaveAttribute("data-state", "open");
      await expect(survey.getByRole("heading", { name: "Your tennis level" })).toBeVisible();
      await survey.getByRole("button", { name: "Start" }).click();
      const seeLevel = survey.getByRole("button", { name: "See your level" });
      for (let question = 1; question <= 20; question += 1) {
        await expect(survey.getByRole("progressbar")).toHaveAttribute("aria-valuenow", String(question));
        await survey.getByRole("radio").nth(1).check();
        if (await seeLevel.isVisible()) break;
        await survey.getByRole("button", { name: "Next" }).click();
      }
      await seeLevel.click();
      await expect(survey.getByText(/^Your level: \d\.\d$/)).toBeVisible();
      await survey.getByRole("button", { name: "Done" }).click();
      await expect(survey).toHaveCount(0);

      // Back on Find a match: a level now, so nothing about the survey or Beginner games.
      await expect(sheet(page)).toHaveAttribute("data-state", "open");
      await expect(offer(page)).toHaveCount(0);
      await expect(sheet(page).getByText(/You only match Beginner games/)).toHaveCount(0);
      await expect(days(page).getByRole("button", { pressed: true })).toHaveCount(1);
      await sendAndReadBody(page);
      await expect(searching(page)).toBeVisible();
    });

    test("is offered in Romanian", async ({ page }) => {
      await page.goto("/ro?sheet=find");
      const s = sheet(page);
      await expect(s.locator("[aria-busy]")).toHaveCount(0);
      const card = s.getByRole("group", { name: "Nu ai încă un nivel la tenis" });
      await expect(card).toContainText("primești doar meciuri de nivel începător");
      await expectLayoutOk(page, { within: "dialog[open]" });
      await card.getByRole("button", { name: "Sari peste" }).click();
      await expect(
        s.getByText("Primești doar meciuri de nivel începător până faci chestionarul de tenis."),
      ).toBeVisible();
      await expect(s.getByRole("button", { name: "Fă chestionarul" })).toBeVisible();
      await expectLayoutOk(page, { within: "dialog[open]" });
    });
  });

  test.describe("the device's location (decision D7)", () => {
    const CLUJ = { lat: IN_CLUJ.latitude, lng: IN_CLUJ.longitude };
    const BRASOV = { lat: IN_BRASOV.latitude, lng: IN_BRASOV.longitude };
    const where = (page: Page, city: string) =>
      sheet(page).getByRole("button", { name: new RegExp(`^${city}`) });
    const distance = (page: Page) => sheet(page).getByRole("group", { name: "Distance", exact: true });

    test("is asked for each time the sheet opens, and not again when sending", async ({ page }) => {
      await shareLocation(page, IN_CLUJ);
      const asks = await countLocationAsks(page);
      await page.goto("/");
      // The map behind Home reads the location once, as the browser allows it (COURTAL-259).
      await expect(page.locator("img[data-city]")).toHaveAttribute("data-loaded", { timeout: 15_000 });
      const before = await asks();
      await page.getByRole("button", { name: "Find a match" }).click();
      await expect(where(page, "Cluj-Napoca")).toContainText("Players and courts in this city");
      expect(await asks()).toBe(before + 1);
      await pickSaturdayEvening(page);
      expect(await sendAndReadBody(page)).toMatchObject({ cityId: "cluj", near: CLUJ });
      expect(await asks()).toBe(before + 1);

      // The next search asks again. The browser may answer with a place under a minute old.
      await openFindAgain(page);
      await pickSaturdayEvening(page);
      expect(await sendAndReadBody(page)).toMatchObject({ cityId: "cluj", near: CLUJ });
      expect(await asks()).toBe(before + 2);
    });

    test("away from their own city, searches the city the player is in and leaves the profile alone", async ({
      page,
    }) => {
      const saved = await shareLocation(page, IN_BRASOV);
      await openFind(page);
      await expect(where(page, "Brașov")).toBeVisible();
      await expect(sheet(page).getByText("Near you")).toHaveCount(0);
      await expect(distance(page)).toBeVisible();
      await expectLayoutOk(page, { within: "dialog[open]" });
      await pickSaturdayEvening(page);
      expect(await sendAndReadBody(page)).toMatchObject({ cityId: "bv", near: BRASOV, distanceKm: 5 });
      expect(saved).toEqual([]);
    });

    test("in another city they pick, searches all of it, with no distance to choose", async ({ page }) => {
      const saved = await shareLocation(page, IN_BRASOV);
      await openFind(page);
      await where(page, "Brașov").click();
      await sheet(page).getByRole("searchbox", { name: "Town or commune" }).fill("cluj");
      await sheet(page)
        .getByRole("list")
        .getByRole("button", { name: /^Cluj-Napoca/ })
        .click();
      await expect(where(page, "Cluj-Napoca")).toHaveAttribute("aria-expanded", "false");
      await expect(distance(page)).toHaveCount(0);
      await pickSaturdayEvening(page);
      expect(await sendAndReadBody(page)).toMatchObject({ cityId: "cluj", near: null });
      expect(saved).toEqual([]);
    });

    test("when refused, all of their own city is searched, and it is asked again next time", async ({
      page,
    }) => {
      const asks = await countLocationAsks(page);
      await openFind(page);
      await expect(where(page, "Cluj-Napoca")).toContainText("Players and courts in this city");
      await expect(distance(page)).toHaveCount(0);
      await pickSaturdayEvening(page);
      expect(await sendAndReadBody(page)).toMatchObject({ cityId: "cluj", near: null });
      await expect(searching(page)).toBeVisible();

      await openFindAgain(page);
      await pickSaturdayEvening(page);
      expect((await sendAndReadBody(page)).near).toBeNull();
      expect(await asks()).toBe(2);
    });

    test("a late answer never replaces a city the player picked", async ({ page }) => {
      await setUpPlaces(page);
      // A device that answers only when the test says so.
      await page.addInitScript((coords) => {
        navigator.geolocation.getCurrentPosition = (found) => {
          (window as unknown as { answer: () => void }).answer = () =>
            found({ coords } as GeolocationPosition);
        };
      }, IN_BRASOV);
      await openFind(page);
      await expect(where(page, "Cluj-Napoca")).toContainText("Checking where you are");
      await where(page, "Cluj-Napoca").click();
      await sheet(page).getByRole("searchbox", { name: "Town or commune" }).fill("cluj");
      await sheet(page)
        .getByRole("list")
        .getByRole("button", { name: /^Cluj-Napoca/ })
        .click();
      const located = page.waitForResponse("**/api/v1/places/locate");
      await page.evaluate(() => (window as unknown as { answer: () => void }).answer());
      await located;
      await expect(distance(page)).toHaveCount(0);
      await expect(where(page, "Cluj-Napoca")).toBeVisible();
      await pickSaturdayEvening(page);
      expect(await sendAndReadBody(page)).toMatchObject({ cityId: "cluj", near: null });
    });

    test('"Use my location" goes back to where the player is, and saves nothing', async ({ page }) => {
      const saved = await shareLocation(page, IN_BRASOV);
      await openFind(page);
      await where(page, "Brașov").click();
      await sheet(page).getByRole("searchbox", { name: "Town or commune" }).fill("cluj");
      await sheet(page)
        .getByRole("list")
        .getByRole("button", { name: /^Cluj-Napoca/ })
        .click();
      await where(page, "Cluj-Napoca").click();
      await sheet(page).getByRole("button", { name: "Use my location" }).click();
      await expect(where(page, "Brașov")).toHaveAttribute("aria-expanded", "false");
      await expect(distance(page)).toBeVisible();
      await pickSaturdayEvening(page);
      expect(await sendAndReadBody(page)).toMatchObject({ cityId: "bv", near: BRASOV });
      expect(saved).toEqual([]);
    });

    test("editing a request keeps its city, and measures from the device again when it is there", async ({
      page,
    }) => {
      await shareLocation(page, IN_CLUJ);
      await page.goto(`/?sheet=find:${REQUEST_ID}`);
      await expect(sheet(page).getByRole("button", { name: "Padel", pressed: true })).toBeVisible();
      await expect(sheet(page).getByRole("radio", { name: "10 km" })).toHaveAttribute("aria-checked", "true");
      await cell(page, "Sunday 13 December", 10).click();
      expect(await sendAndReadBody(page, "PUT")).toMatchObject({ cityId: "cluj", near: CLUJ });
    });

    test("editing a request from another city keeps its city, and searches all of it", async ({ page }) => {
      await shareLocation(page, IN_BRASOV);
      await page.goto(`/?sheet=find:${REQUEST_ID}`);
      await expect(sheet(page).getByRole("button", { name: "Padel", pressed: true })).toBeVisible();
      await expect(where(page, "Cluj-Napoca")).toBeVisible();
      await expect(distance(page)).toHaveCount(0);
      await cell(page, "Sunday 13 December", 10).click();
      expect(await sendAndReadBody(page, "PUT")).toMatchObject({ cityId: "cluj", near: null });
    });
  });

  test("is in Romanian for Romanian pages", async ({ page }) => {
    await page.goto("/ro?sheet=find");
    const s = sheet(page);
    await expect(s.getByRole("heading", { name: "Găsește un meci" })).toBeVisible();
    await expect(s.getByText("Zile în care poți juca")).toBeVisible();
    await expect(s.getByText("Jucători și terenuri din acest oraș")).toBeVisible();
    await expect(s.getByText("Lângă tine")).toHaveCount(0);
    // Times waits for the days, and says so.
    await expect(
      s.getByRole("group", { name: "Ore", exact: true }).locator(":scope > fieldset"),
    ).toHaveAttribute("disabled", "");
    await expect(s.getByText("Alege mai întâi zilele.", { exact: true })).toBeVisible();
    // With different times per day on, the prototype's line says it.
    await s.getByRole("switch", { name: "Ore diferite pe zile" }).click();
    await expect(s.getByText("Alege mai întâi zilele, apoi marchează orele pentru fiecare.")).toBeVisible();
  });

  test("fits the screen, keeps every control reachable and passes axe", async ({ page }) => {
    await openFind(page);
    await expectLayoutOk(page, { within: "dialog[open]" });
    let results = await new AxeBuilder({ page }).include('dialog[data-sheet="find"]').analyze();
    expect(results.violations).toEqual([]);

    // Five days: the widest grid whose columns must still be 44 px wide, which the layout check measures.
    for (const day of ["Thursday 10", "Friday 11", "Saturday 12", "Sunday 13", "Monday 14"]) {
      await days(page)
        .getByRole("button", { name: `${day} December` })
        .click();
    }
    await perDay(page).click();
    await expect(grid(page).getByRole("button").first()).toBeVisible();
    await expectLayoutOk(page, { within: "dialog[open]" });

    // The widest grid: every day, every hour.
    await sheet(page).getByRole("button", { name: "Every day" }).click();
    await sheet(page).getByRole("button", { name: "All of Saturday 12 December" }).click();
    await expectLayoutOk(page, { within: "dialog[open]" });
    results = await new AxeBuilder({ page }).include('dialog[data-sheet="find"]').analyze();
    expect(results.violations).toEqual([]);
  });
});
