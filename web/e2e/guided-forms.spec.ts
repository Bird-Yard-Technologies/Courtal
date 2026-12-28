import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import { IN_CLUJ, shareLocation } from "./location-fixtures";
import { chooseVenue, setUpVenues } from "./venues-fixtures";

/*
 * Find a match and Organise, filled in one part at a time (COURTAL-130): a part is greyed out until the
 * part above it is complete and says what to do first, and the sheet's button, pressed with something
 * missing, sends nothing and marks the incomplete parts in red, each with a line.
 *
 * The tests answer /me (a tennis player with a level) and the venues themselves; sending goes to the Prism
 * mock server unless a test answers it. The time is fixed at Thursday 10 December 2026, 15:00 in Cluj.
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

const FIND = 'dialog[data-sheet="find"]';
const ORGANISE = 'dialog[data-sheet="organise"]';
const part = (sheet: Locator, name: string) => sheet.getByRole("group", { name, exact: true });
const line = (sheet: Locator, name: string) => part(sheet, name).locator("p[id]").first();
/** The controls of a part: disabled while the part is greyed out. The label and what is beside it are not. */
const controls = (sheet: Locator, name: string) => part(sheet, name).locator(":scope > fieldset");
/** A toast with something in it. */
const toast = (page: Page) => page.getByRole("status").filter({ hasText: /\S/ });

/** Marked in red: `aria-invalid`, and the line that says why is its description. */
async function expectMarked(sheet: Locator, name: string, text: string) {
  await expect(part(sheet, name)).toHaveAttribute("aria-invalid", "true");
  await expect(part(sheet, name)).toHaveAccessibleDescription(text);
  await expect(line(sheet, name)).toHaveText(text);
  // The line is in the danger colour, never the only sign: the text says what is missing.
  await expect(line(sheet, name)).toHaveCSS("color", "rgb(196, 18, 47)");
}

async function expectNotMarked(sheet: Locator, name: string) {
  await expect(part(sheet, name)).not.toHaveAttribute("aria-invalid", "true");
}

/** Greyed out: unavailable to screen readers, with a line saying what to do first. */
async function expectWaiting(sheet: Locator, name: string, text: string) {
  await expect(part(sheet, name)).toHaveAttribute("data-part", /locked|missing/);
  await expect(controls(sheet, name)).toHaveAttribute("disabled", "");
  await expect(line(sheet, name)).toHaveText(text);
}

async function setUp(page: Page) {
  await page.clock.setFixedTime(new Date("2026-12-10T13:00:00Z"));
  await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: ME }));
  await setUpVenues(page);
}

/** Counts the requests that would send the form. */
function countSends(page: Page, path: string) {
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET" && new URL(request.url()).pathname === path) sent.push(request.method());
  });
  return sent;
}

async function openFind(page: Page, path = "/") {
  await page.goto(`${path}?sheet=find`);
  const sheet = page.locator(FIND);
  await expect(sheet).toHaveAttribute("data-state", "open");
  await expect(sheet.locator("[aria-busy]")).toHaveCount(0);
  await page.waitForTimeout(500);
  return sheet;
}

async function openOrganise(page: Page, path = "/") {
  await page.goto(`${path}?sheet=organise`);
  const sheet = page.locator(ORGANISE);
  await expect(sheet).toHaveAttribute("data-state", "open");
  await page.waitForTimeout(500);
  return sheet;
}

const refuse = (field: string, message: string) => (route: Route) =>
  route.request().method() === "POST"
    ? route.fulfill({
        status: 400,
        contentType: "application/problem+json",
        json: {
          type: "https://courtal.app/problems/validation",
          title: "Some fields are not valid",
          status: 400,
          detail: "Check the fields listed in errors.",
          errors: [{ field, message }],
        },
      })
    : route.fallback();

test.describe("Find a match, one part at a time", () => {
  test.beforeEach(async ({ page }) => {
    await setUp(page);
    // Distance is there only for a player who shares where they are (COURTAL-262).
    await shareLocation(page, IN_CLUJ);
  });

  test("Times waits for a day and Distance for a time, each saying what to do first", async ({ page }) => {
    const s = await openFind(page);
    await expect(controls(s, "Days you can play")).not.toHaveAttribute("disabled");
    await expectWaiting(s, "Times", "Pick your days first.");
    await expectWaiting(s, "Distance", "Pick your times first.");
    // Greyed out means out of reach: for a tap, for the keyboard and for a screen reader.
    const evening = s.getByRole("button", { name: /^Evening/ });
    await expect(evening).toBeDisabled();
    await evening.focus();
    await expect(evening).not.toBeFocused();
    await expect(s.getByRole("radio", { name: "10 km" })).toBeDisabled();
    await expectLayoutOk(page, { within: "dialog[open]" });
    const results = await new AxeBuilder({ page }).include(FIND).analyze();
    expect(results.violations).toEqual([]);

    // The switch beside the label still works, and Times then says it as the prototype does.
    const perDay = s.getByRole("switch", { name: "Different times per day" });
    await perDay.click();
    await expectWaiting(s, "Times", "Pick your days first, then mark the hours for each one.");
    await perDay.click();

    await s.getByRole("button", { name: "Saturday 12 December" }).click();
    await expect(controls(s, "Times")).not.toHaveAttribute("disabled");
    await expect(s.getByText("Pick your days first.")).toHaveCount(0);
    await expectWaiting(s, "Distance", "Pick your times first.");

    await evening.click();
    await expect(controls(s, "Distance")).not.toHaveAttribute("disabled");
    await expect(s.locator('[data-part="locked"]')).toHaveCount(0);
    await s.getByRole("radio", { name: "10 km" }).click();
    await expect(s.getByRole("radio", { name: "10 km" })).toBeChecked();

    // Taking the day off again greys the parts below it out, with what they held.
    await s.getByRole("button", { name: "Saturday 12 December" }).click();
    await expectWaiting(s, "Times", "Pick your days first.");
    await expect(evening).toHaveAttribute("aria-pressed", "true");
  });

  test("Send request with something missing sends nothing and marks what is missing", async ({ page }) => {
    const sent = countSends(page, "/api/v1/me/match-requests");
    const s = await openFind(page);
    const send = s.getByRole("button", { name: "Send request" });
    await expect(send).toBeEnabled();
    await expect(s.locator('[aria-invalid="true"]')).toHaveCount(0);

    await send.click();
    await expectMarked(s, "Days you can play", "Pick at least one day.");
    // Times is missing too. It is still waiting for the days, so its line says that.
    await expectMarked(s, "Times", "Pick your days first.");
    // Distance has a value: it waits, and is not missing.
    await expectNotMarked(s, "Distance");
    await expect(part(s, "Days you can play")).toBeFocused();
    await expect(part(s, "Days you can play")).toBeInViewport({ ratio: 1 });
    await expect(s).toHaveAttribute("data-state", "open");
    await page.waitForTimeout(400);
    await expectLayoutOk(page, { within: "dialog[open]" });
    const results = await new AxeBuilder({ page }).include(FIND).analyze();
    expect(results.violations).toEqual([]);

    // A mark goes as soon as its part is complete.
    await s.getByRole("button", { name: "Saturday 12 December" }).click();
    await expectNotMarked(s, "Days you can play");
    await expectMarked(s, "Times", "Pick at least one time.");
    await s.getByRole("button", { name: /^Evening/ }).click();
    await expect(s.locator('[aria-invalid="true"]')).toHaveCount(0);
    // And does not come back by itself when the part is emptied again.
    await s.getByRole("button", { name: /^Evening/ }).click();
    await expectNotMarked(s, "Times");
    await s.getByRole("button", { name: /^Evening/ }).click();
    expect(sent).toEqual([]);

    await send.click();
    await expect(page.getByRole("heading", { name: "Finding your match" })).toBeVisible();
    expect(sent).toEqual(["POST"]);
  });

  test("with Reduce Motion the first missing part is on screen at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const s = await openFind(page);
    // From the bottom of the form, where Send request is pressed.
    await part(s, "Distance").scrollIntoViewIfNeeded();
    await s.getByRole("button", { name: "Send request" }).click();
    await expect(part(s, "Days you can play")).toBeFocused();
    await expect(part(s, "Days you can play")).toBeInViewport({ ratio: 1 });
  });

  test("with different times per day, asks for an hour on every day", async ({ page }) => {
    const s = await openFind(page);
    await s.getByRole("button", { name: "Thursday 10 December" }).click();
    await s.getByRole("button", { name: "Saturday 12 December" }).click();
    await s.getByRole("switch", { name: "Different times per day" }).click();
    const grid = s.getByRole("group", { name: "Hours you can play" });
    await grid.getByRole("button", { name: "Thursday 10 December, 18:00-19:00" }).click();

    await s.getByRole("button", { name: "Send request" }).click();
    await expectMarked(s, "Times", "Mark at least one hour for every day you picked.");
    await expectNotMarked(s, "Days you can play");
    await expect(part(s, "Times")).toBeFocused();
    // The hour grid is taller than the sheet: it shows from its top, so the line that says why is on screen.
    await expect(line(s, "Times")).toBeInViewport({ ratio: 1 });

    await grid.getByRole("button", { name: "Saturday 12 December, 09:00-10:00" }).click();
    await expect(s.locator('[aria-invalid="true"]')).toHaveCount(0);
  });

  test("shows what the API refuses on the part it names", async ({ page }) => {
    await page.route("**/api/v1/me/match-requests", refuse("days[0]", "This day has already passed."));
    const s = await openFind(page);
    await s.getByRole("button", { name: "Saturday 12 December" }).click();
    await s.getByRole("button", { name: /^Evening/ }).click();
    await s.getByRole("button", { name: "Send request" }).click();

    await expectMarked(s, "Days you can play", "This day has already passed.");
    await expect(part(s, "Days you can play")).toBeFocused();
    await expect(s).toHaveAttribute("data-state", "open");
    await expect(toast(page)).toHaveCount(0);

    // The message stays until the part it is about changes.
    await s.getByRole("radio", { name: "10 km" }).click();
    await expectMarked(s, "Days you can play", "This day has already passed.");
    await s.getByRole("button", { name: "Sunday 13 December" }).click();
    await expect(s.locator('[aria-invalid="true"]')).toHaveCount(0);
  });

  test("says the request could not be sent when the API names a field the form does not have", async ({
    page,
  }) => {
    await page.route("**/api/v1/me/match-requests", refuse("sportId", "Unknown sport."));
    const s = await openFind(page);
    await s.getByRole("button", { name: "Saturday 12 December" }).click();
    await s.getByRole("button", { name: /^Evening/ }).click();
    await s.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByRole("status")).toHaveText("The request could not be sent. Try again.");
    await expect(s.locator('[aria-invalid="true"]')).toHaveCount(0);
  });

  test("says it in Romanian", async ({ page }) => {
    const s = await openFind(page, "/ro");
    await expectWaiting(s, "Ore", "Alege mai întâi zilele.");
    await expectWaiting(s, "Distanță", "Alege mai întâi orele.");
    await s.getByRole("button", { name: "Trimite cererea" }).click();
    await expectMarked(s, "Zile în care poți juca", "Alege cel puțin o zi.");
    await s.getByRole("button", { name: "În fiecare zi" }).click();
    await expectMarked(s, "Ore", "Alege cel puțin un interval.");
    await s.getByRole("switch", { name: "Ore diferite pe zile" }).click();
    await expectMarked(s, "Ore", "Marchează cel puțin o oră pentru fiecare zi aleasă.");
    await expectLayoutOk(page, { within: "dialog[open]" });
  });
});

test.describe("Organise, one part at a time", () => {
  test.beforeEach(async ({ page }) => {
    await setUp(page);
  });

  test("with a court, each part waits for the one above it", async ({ page }) => {
    const s = await openOrganise(page);
    // Everything down to the venue always has a value, and the venue is where the order starts.
    await expect(controls(s, "Venue")).not.toHaveAttribute("disabled");
    await expectWaiting(s, "Day", "Choose the venue first.");
    await expectWaiting(s, "Start", "Pick the day first.");
    await expectWaiting(s, "Length", "Pick the start time first.");
    await expectWaiting(s, "Repeat", "Pick the start time first.");
    await expectWaiting(s, "Who can join", "Pick the start time first.");
    await expect(s.getByRole("button", { name: "19:00" })).toBeDisabled();
    await expect(s.getByRole("radio", { name: "120 min" })).toBeDisabled();
    await expect(s.getByRole("switch", { name: "Open to everyone" })).toBeDisabled();
    await expectLayoutOk(page, { within: "dialog[open]" });
    const results = await new AxeBuilder({ page }).include(ORGANISE).analyze();
    expect(results.violations).toEqual([]);

    await chooseVenue(page, ORGANISE, "clu", "Terenuri tenis Clujana");
    await expect(controls(s, "Day")).not.toHaveAttribute("disabled");
    await expectWaiting(s, "Start", "Pick the day first.");

    await part(s, "Day").getByRole("button").nth(2).click();
    await expect(controls(s, "Start")).not.toHaveAttribute("disabled");
    await expectWaiting(s, "Length", "Pick the start time first.");

    await s.getByRole("button", { name: "19:00" }).click();
    await expect(s.locator('[data-part="locked"]')).toHaveCount(0);
    await s.getByRole("radio", { name: "120 min" }).click();
    await s.getByRole("switch", { name: "Open to everyone" }).click();
    await expect(s.getByRole("switch", { name: "Open to everyone" })).toBeChecked();

    // Clearing the venue greys out what comes after it, with what it held.
    await s.getByRole("combobox", { name: "Venue" }).fill("");
    await expectWaiting(s, "Day", "Choose the venue first.");
    await expect(s.getByRole("button", { name: "19:00" })).toHaveAttribute("aria-pressed", "true");
  });

  test("Create game with something missing sends nothing and marks what is missing", async ({ page }) => {
    const sent = countSends(page, "/api/v1/games");
    const s = await openOrganise(page);
    const create = s.getByRole("button", { name: "Create game" });
    await expect(create).toBeEnabled();

    await create.click();
    await expectMarked(s, "Venue", "Choose a venue or type its name.");
    const field = s.getByRole("combobox", { name: "Venue" });
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toHaveAccessibleDescription("Choose a venue or type its name.");
    await expectMarked(s, "Day", "Choose the venue first.");
    await expectMarked(s, "Start", "Pick the day first.");
    for (const name of ["Length", "Repeat", "Who can join"]) await expectNotMarked(s, name);
    await expect(part(s, "Venue")).toBeFocused();
    // The map arrives after the scroll and makes the part taller: the part is kept on screen, field included.
    await expect(part(s, "Venue")).toBeInViewport({ ratio: 1 });
    await expect(field).toBeInViewport({ ratio: 1 });
    await page.waitForTimeout(400);
    await expectLayoutOk(page, { within: "dialog[open]" });
    const results = await new AxeBuilder({ page }).include(ORGANISE).analyze();
    expect(results.violations).toEqual([]);

    // A typed place completes the venue as well as a chosen one.
    await field.fill("Behind the school");
    await expectNotMarked(s, "Venue");
    await expect(field).not.toHaveAttribute("aria-invalid", "true");
    await expectMarked(s, "Day", "Pick a day.");
    await part(s, "Day").getByRole("button").nth(2).click();
    await expectMarked(s, "Start", "Pick a start time.");
    await s.getByRole("button", { name: "19:00" }).click();
    await expect(s.locator('[aria-invalid="true"]')).toHaveCount(0);
    expect(sent).toEqual([]);

    await create.click();
    await expect(page.locator('dialog[data-sheet="share"]')).toHaveAttribute("data-state", "open");
    expect(sent).toEqual(["POST"]);
  });

  test("with Find one later, Times waits for the days and Who can join for the times", async ({ page }) => {
    const s = await openOrganise(page);
    await s.getByRole("radiogroup", { name: "Court" }).getByRole("radio", { name: "Find one later" }).click();
    await expect(controls(s, "Days you can play")).not.toHaveAttribute("disabled");
    await expectWaiting(s, "Times", "Pick your days first.");
    await expectWaiting(s, "Who can join", "Pick your times first.");
    await expectLayoutOk(page, { within: "dialog[open]" });

    await s.getByRole("button", { name: "Create game" }).click();
    await expectMarked(s, "Days you can play", "Pick at least one day.");
    await expectMarked(s, "Times", "Pick your days first.");
    await expect(part(s, "Days you can play")).toBeFocused();

    await part(s, "Days you can play").getByRole("button").nth(1).click();
    await expectMarked(s, "Times", "Pick at least one time.");
    await s.getByRole("button", { name: /^Evening/ }).click();
    await expect(s.locator('[aria-invalid="true"]')).toHaveCount(0);
    await expect(s.locator('[data-part="locked"]')).toHaveCount(0);

    // Back to "I have a court": that form's own parts, with no marks left over.
    await s.getByRole("radiogroup", { name: "Court" }).getByRole("radio", { name: "I have a court" }).click();
    await expectWaiting(s, "Day", "Choose the venue first.");
    await expect(s.locator('[aria-invalid="true"]')).toHaveCount(0);
  });

  test("shows what the API refuses on the part it names", async ({ page }) => {
    await page.route("**/api/v1/games", refuse("startTime", "This time has already passed."));
    const s = await openOrganise(page);
    await chooseVenue(page, ORGANISE, "clu", "Terenuri tenis Clujana");
    await part(s, "Day").getByRole("button").first().click();
    await s.getByRole("button", { name: "18:00" }).click();
    await s.getByRole("button", { name: "Create game" }).click();

    await expectMarked(s, "Start", "This time has already passed.");
    await expect(part(s, "Start")).toBeFocused();
    await expect(part(s, "Start")).toBeInViewport();
    await expect(toast(page)).toHaveCount(0);
    await expect(s).toHaveAttribute("data-state", "open");

    await s.getByRole("button", { name: "19:00" }).click();
    await expect(s.locator('[aria-invalid="true"]')).toHaveCount(0);
  });

  test("says it in Romanian", async ({ page }) => {
    const s = await openOrganise(page, "/ro");
    await expectWaiting(s, "Zi", "Alege mai întâi locația.");
    await expectWaiting(s, "Ora", "Alege mai întâi ziua.");
    await expectWaiting(s, "Cine poate intra", "Alege mai întâi ora de început.");
    await s.getByRole("button", { name: "Creează meciul" }).click();
    await expectMarked(s, "Locație", "Alege o locație sau scrie-i numele.");
    await s.getByRole("combobox", { name: "Locație" }).fill("Arena");
    await expectMarked(s, "Zi", "Alege o zi.");
    await part(s, "Zi").getByRole("button").first().click();
    await expectMarked(s, "Ora", "Alege ora de început.");
    await expectLayoutOk(page, { within: "dialog[open]" });
  });
});
