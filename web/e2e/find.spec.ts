import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page, Request, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import { fingerDrag, fingerHoldAndDrag } from "./find-touch";

/*
 * The Find a match sheet (COURTAL-83). Sending goes to the Prism mock server, which checks the body against
 * the contract. The tests answer /me (a tennis player at Intermediate) and the request being edited
 * themselves. The time is fixed at Thursday 10 December 2026, 15:00 in Cluj, so the week runs from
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
  sports: [{ sportId: "tennis", levelId: "adv" }],
  signInMethods: ["email"],
  createdAt: "2026-11-01T10:00:00Z",
};

const REQUEST_ID = "5d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const EDITED = {
  id: REQUEST_ID,
  status: "open",
  sportId: "padel",
  levelId: "beg",
  cityId: "cluj",
  distanceKm: 10,
  near: null,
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
  // The sport comes from /me once it has loaded.
  await expect(sheet(page).getByRole("button", { name: "Tennis", pressed: true })).toBeVisible();
  await page.waitForTimeout(500);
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

const pressed = (locator: Locator) => expect(locator).toHaveAttribute("aria-pressed", "true");
const notPressed = (locator: Locator) => expect(locator).toHaveAttribute("aria-pressed", "false");

test.describe("Find a match", () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await setUp(page, baseURL);
  });

  test("sends the request in screenshot 05-find, with time windows", async ({ page }) => {
    await openFind(page);
    const s = sheet(page);
    await expect(s.getByRole("heading", { name: "Find a match" })).toBeVisible();
    await expect(s.getByText("Near you")).toBeVisible();
    // The level they play their main sport at.
    await expect(s.getByRole("radio", { name: "Advanced" })).toHaveAttribute("aria-checked", "true");
    await expect(s.getByRole("radio", { name: "5 km" })).toHaveAttribute("aria-checked", "true");
    await expect(s.getByRole("button", { name: /^Anytime/ })).toHaveAccessibleName(
      "Anytime No restrictions, any hour",
    );
    await expect(sendButton(page)).toBeDisabled();

    await s.getByRole("radio", { name: "Intermediate" }).click();
    await days(page).getByRole("button", { name: "Saturday 12 December" }).click();
    await days(page).getByRole("button", { name: "Monday 14 December" }).click();
    await expect(sendButton(page)).toBeDisabled();
    await s.getByRole("button", { name: /^Evening/ }).click();
    await s.getByRole("button", { name: /^Morning/ }).click();
    await s.getByRole("radio", { name: "10 km" }).click();
    await expect(sendButton(page)).toBeEnabled();

    const body = await sendAndReadBody(page);
    expect(body).toEqual({
      sportId: "tennis",
      levelId: "int",
      cityId: "cluj",
      distanceKm: 10,
      near: null,
      days: ["2026-12-12", "2026-12-14"],
      perDay: false,
      timeWindowIds: ["morning", "evening"],
      hoursByDay: [],
    });
    await expect(page.getByRole("status")).toHaveText(
      "Request sent. We'll tell you as soon as someone fits.",
    );
    await expect(sheet(page)).toHaveCount(0);
    await expect(page).toHaveURL("/");

    // The next request starts empty again.
    await openFind(page);
    await expect(days(page).getByRole("button", { pressed: true })).toHaveCount(0);
    await expect(sendButton(page)).toBeDisabled();
  });

  test('"Every day" picks the week and becomes "Clear"; Anytime goes on its own', async ({ page }) => {
    await openFind(page);
    const s = sheet(page);
    await s.getByRole("button", { name: "Every day" }).click();
    await expect(days(page).getByRole("button", { pressed: true })).toHaveCount(7);
    await s.getByRole("button", { name: "Clear" }).click();
    await expect(days(page).getByRole("button", { pressed: true })).toHaveCount(0);
    await expect(s.getByRole("button", { name: "Every day" })).toBeVisible();

    await s.getByRole("button", { name: /^Midday/ }).click();
    await s.getByRole("button", { name: /^Anytime/ }).click();
    await pressed(s.getByRole("button", { name: /^Anytime/ }));
    await notPressed(s.getByRole("button", { name: /^Midday/ }));
    await s.getByRole("button", { name: /^Afternoon/ }).click();
    await notPressed(s.getByRole("button", { name: /^Anytime/ }));
  });

  test("sends hours per day, picked with taps, a day header and a mouse drag", async ({ page }) => {
    await openFind(page);
    const s = sheet(page);
    await perDay(page).click();
    await expect(s.getByText("Pick your days first, then mark the hours for each one.")).toBeVisible();

    await days(page).getByRole("button", { name: "Thursday 10 December" }).click();
    await days(page).getByRole("button", { name: "Saturday 12 December" }).click();
    await expect(
      s.getByText("Tap or drag across the hours you can play. Tap a day to select all of it."),
    ).toBeVisible();
    await expect(sendButton(page)).toBeDisabled();

    // A tap picks an hour, a second tap unpicks it.
    await cell(page, "Thursday 10 December", 8).click();
    await pressed(cell(page, "Thursday 10 December", 8));
    await cell(page, "Thursday 10 December", 8).click();
    await notPressed(cell(page, "Thursday 10 December", 8));

    // A tap on the day picks all of it.
    await s.getByRole("button", { name: "All of Thursday 10 December" }).click();
    await pressed(s.getByRole("button", { name: "All of Thursday 10 December" }));
    await pressed(cell(page, "Thursday 10 December", 22));

    // A mouse drag down Saturday from 18:00 to 21:00.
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
    await expect(page.getByRole("status")).toHaveText(
      "Request sent. We'll tell you as soon as someone fits.",
    );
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
    expect(await sheetScroll(page)).toBeGreaterThan(before + 60);
    await notPressed(cell(page, "Friday 11 December", 14));
    await notPressed(cell(page, "Friday 11 December", 13));

    // A tap still picks one hour.
    await cell(page, "Friday 11 December", 12).tap();
    await pressed(cell(page, "Friday 11 December", 12));
  });

  test("opens an open request prefilled and saves the changes", async ({ page }) => {
    await page.goto(`/?sheet=find:${REQUEST_ID}`);
    const s = sheet(page);
    await expect(s).toHaveAttribute("data-state", "open");
    await expect(s.getByRole("button", { name: "Padel", pressed: true })).toBeVisible();
    await expect(s.getByRole("radio", { name: "Beginner" })).toHaveAttribute("aria-checked", "true");
    await expect(s.getByRole("radio", { name: "10 km" })).toHaveAttribute("aria-checked", "true");
    await expect(perDay(page)).toHaveAttribute("aria-checked", "true");
    // Wednesday 9 has passed, so only Friday and Sunday are left.
    await expect(days(page).getByRole("button", { pressed: true })).toHaveCount(2);
    await pressed(cell(page, "Friday 11 December", 18));
    await pressed(cell(page, "Sunday 13 December", 9));

    await cell(page, "Sunday 13 December", 10).click();
    const body = await sendAndReadBody(page, "PUT");
    expect(body).toMatchObject({
      sportId: "padel",
      levelId: "beg",
      distanceKm: 10,
      days: ["2026-12-11", "2026-12-13"],
      perDay: true,
      hoursByDay: [
        { day: "2026-12-11", hours: [18, 19] },
        { day: "2026-12-13", hours: [9, 10] },
      ],
    });
    await expect(page.getByRole("status")).toHaveText("Request saved.");
    await expect(s).toHaveCount(0);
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
    await expect(sendButton(page)).toBeDisabled();

    await days(page).getByRole("button", { name: "Saturday 12 December" }).click();
    await s.getByRole("button", { name: /^Evening/ }).click();
    const body = await sendAndReadBody(page, "POST");
    expect(body).toMatchObject({ sportId: "tennis", days: ["2026-12-12"], timeWindowIds: ["evening"] });
    await expect(page.getByRole("status")).toHaveText(
      "Request sent. We'll tell you as soon as someone fits.",
    );
  });

  test("is in Romanian for Romanian pages", async ({ page }) => {
    await page.goto("/ro?sheet=find");
    const s = sheet(page);
    await expect(s.getByRole("heading", { name: "Găsește un meci" })).toBeVisible();
    await expect(s.getByText("Zile în care poți juca")).toBeVisible();
    await expect(s.getByRole("button", { name: "Trimite cererea" })).toBeDisabled();
    await s.getByRole("switch", { name: "Ore diferite pe zile" }).click();
    await expect(s.getByText("Alege mai întâi zilele, apoi marchează orele pentru fiecare.")).toBeVisible();
  });

  test("fits the screen, keeps every control reachable and passes axe", async ({ page }) => {
    await openFind(page);
    await expectLayoutOk(page, { within: "dialog[open]" });
    let results = await new AxeBuilder({ page }).include('dialog[data-sheet="find"]').analyze();
    expect(results.violations).toEqual([]);

    // The widest grid: every day, every hour.
    await sheet(page).getByRole("button", { name: "Every day" }).click();
    await perDay(page).click();
    await sheet(page).getByRole("button", { name: "All of Saturday 12 December" }).click();
    await expectLayoutOk(page, { within: "dialog[open]" });
    results = await new AxeBuilder({ page }).include('dialog[data-sheet="find"]').analyze();
    expect(results.violations).toEqual([]);
  });
});
