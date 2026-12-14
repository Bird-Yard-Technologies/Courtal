import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page, Request } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import { fakePush, pushSeen, setUpNotifications, SUBSCRIPTION } from "./push-fixtures";

/*
 * The Organise a game sheet (COURTAL-60), against the Prism mock server. Creating a game needs a session:
 * until sign-in exists on the website (COURTAL-54 and 55), the tests set the session cookie the mock checks.
 */

const sheet = (page: Page) => page.locator('dialog[data-sheet="organise"]');
const createButton = (page: Page) => sheet(page).getByRole("button", { name: "Create game" });

async function signIn(page: Page, baseURL: string | undefined) {
  await page.context().addCookies([{ name: "courtal_session", value: "e2e", url: baseURL! }]);
}

async function openOrganise(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Organise a game" }).click();
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
  await expect(page).toHaveURL(/\?sheet=organise$/);
  await page.waitForTimeout(500);
}

async function addName(page: Page, position: string, name: string) {
  const row = sheet(page).getByRole("group", { name: position, exact: true });
  await row.getByRole("button", { name: "Add player" }).first().click();
  await sheet(page).getByRole("textbox", { name: "Player name" }).fill(name);
  await sheet(page).getByRole("button", { name: "Add", exact: true }).click();
  await expect(row.getByRole("button", { name: `Remove ${name}` })).toBeVisible();
}

const radio = (scope: Locator, group: string, option: string) =>
  scope.getByRole("radiogroup", { name: group }).getByRole("radio", { name: option, exact: true });

/** Fills in the game from screenshot 09-organise: Football 6v6 at Făget, Saturday or the 5th day, 19:00. */
async function fillKitGame(page: Page) {
  const s = sheet(page);
  await s.getByRole("group", { name: "Sport" }).getByRole("button", { name: "Football" }).click();
  await radio(s, "Format", "6v6").click();
  await addName(page, "Defender", "Vlad");
  await addName(page, "Forward", "Mara");
  await s.getByRole("button", { name: "Făget Sport Arena" }).click();
  await s.getByRole("group", { name: "Day" }).getByRole("button").nth(4).click();
  await s.getByRole("button", { name: "19:00" }).click();
}

async function createAndReadBody(page: Page) {
  const request = page.waitForRequest(
    (r: Request) => r.url().endsWith("/api/v1/games") && r.method() === "POST",
  );
  await createButton(page).click();
  return (await request).postDataJSON() as Record<string, unknown>;
}

test.describe("Organise a game", () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await signIn(page, baseURL);
  });

  test("creates the game in the screenshots and shows it in the Share sheet", async ({ page }) => {
    await openOrganise(page);
    await expect(createButton(page)).toBeDisabled();
    await fillKitGame(page);
    await expect(sheet(page).getByText("3 of 12 in")).toBeVisible();
    await expect(createButton(page)).toBeEnabled();

    const day = await sheet(page)
      .getByRole("group", { name: "Day" })
      .getByRole("button")
      .nth(4)
      .getAttribute("aria-pressed");
    expect(day).toBe("true");

    const body = await createAndReadBody(page);
    expect(body).toMatchObject({
      sportId: "football",
      formatId: "6v6",
      positionsEnabled: true,
      levelId: "int",
      cityId: "cluj",
      venueId: "faget",
      court: "have",
      startTime: "19:00",
      lengthMinutes: 90,
      repeat: "once",
      openToEveryone: false,
      linkJoin: "instant",
      organiserPositionId: "gk",
      namedPlayers: [
        { positionId: "def", name: "Vlad" },
        { positionId: "fwd", name: "Mara" },
      ],
    });
    expect(body.day).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    await expect(page.getByRole("status")).toHaveText("Game created. Your group chat is ready.");
    const share = page.locator('dialog[data-sheet="share"]');
    await expect(share).toHaveAttribute("data-state", "open");
    await expect(share.getByRole("heading", { name: "Your game is ready." })).toBeVisible();
    await expect(share.getByText("courtal.app/g/7KQ2", { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\?sheet=share:[0-9a-f-]+$/);
    await expect(sheet(page)).toHaveCount(0);

    // The Share sheet loads the game again after a reload, and closing it goes back to Home.
    await page.reload();
    await expect(share.getByText("courtal.app/g/7KQ2", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(share).toHaveCount(0);
    await expect(page).toHaveURL("/");
  });

  test("asks whether to get told about join requests once the game is created", async ({ page }) => {
    await fakePush(page);
    const notifications = await setUpNotifications(page);
    await openOrganise(page);
    // Never on a visit, or while filling in the game.
    const share = page.locator('dialog[data-sheet="share"]');
    const ask = share.getByRole("group", { name: "Notifications" });
    await fillKitGame(page);
    expect((await pushSeen(page)).asked).toBe(0);

    await createButton(page).click();
    await expect(share).toHaveAttribute("data-state", "open");
    await expect(ask.getByText("Get told when people ask to join?")).toBeVisible();
    expect((await pushSeen(page)).asked).toBe(0);
    await page.waitForTimeout(500);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="share"]' });

    await ask.getByRole("button", { name: "Turn on notifications" }).click();
    await expect(page.getByRole("status")).toHaveText("Notifications are on");
    await expect(ask).toHaveCount(0);
    expect(notifications.writes).toEqual([
      { method: "POST", path: "/api/v1/me/push-subscriptions", body: SUBSCRIPTION },
    ]);
    // The game and its link are still there to share.
    await expect(share.getByText("courtal.app/g/7KQ2", { exact: true })).toBeVisible();
  });

  test("does not ask about push when the Share sheet opens again later", async ({ page }) => {
    await fakePush(page);
    await setUpNotifications(page);
    await openOrganise(page);
    await fillKitGame(page);
    await createButton(page).click();
    const share = page.locator('dialog[data-sheet="share"]');
    await expect(share.getByRole("group", { name: "Notifications" })).toBeVisible();
    await page.reload();
    await expect(share.getByText("courtal.app/g/7KQ2", { exact: true })).toBeVisible();
    await page.waitForTimeout(300);
    await expect(share.getByRole("group", { name: "Notifications" })).toHaveCount(0);
  });

  test("plays with or without positions and keeps the players", async ({ page }) => {
    await openOrganise(page);
    await fillKitGame(page);
    const positions = sheet(page).getByRole("switch", { name: "Play with positions" });
    await expect(positions).toHaveAttribute("aria-checked", "true");
    await expect(sheet(page).getByText("Players pick a spot, like goalkeeper")).toBeVisible();

    await positions.click();
    await expect(sheet(page).getByText("Anyone can take any spot")).toBeVisible();
    const players = sheet(page).getByRole("group", { name: "Players", exact: true });
    await expect(players.getByText("3 of 12")).toBeVisible();
    await expect(players.getByRole("button", { name: "Remove Vlad" })).toBeVisible();
    await expect(sheet(page).getByRole("group", { name: "Goalkeeper" })).toHaveCount(0);

    const body = await createAndReadBody(page);
    expect(body).toMatchObject({ positionsEnabled: false, organiserPositionId: null });
    expect(body.namedPlayers).toEqual([
      { positionId: null, name: "Vlad" },
      { positionId: null, name: "Mara" },
    ]);
  });

  test("tennis has no positions and offers the tennis venues", async ({ page }) => {
    await openOrganise(page);
    const s = sheet(page);
    await s.getByRole("group", { name: "Sport" }).getByRole("button", { name: "Tennis" }).click();
    await expect(s.getByRole("switch", { name: "Play with positions" })).toHaveCount(0);
    await expect(s.getByText("4 players")).toBeVisible();
    for (const venue of ["Clujana", "Unirea", "Ciprian Porumb", "Enjoy"]) {
      await expect(
        s.getByRole("group", { name: "Venue" }).getByRole("button", { name: venue }),
      ).toBeVisible();
    }
  });

  test("Find one later replaces the day and time with days and time windows", async ({ page }) => {
    await openOrganise(page);
    const s = sheet(page);
    await radio(s, "Court", "Find one later").click();
    await expect(s.getByText("Players pick from your times. Book once it fills.")).toBeVisible();
    await expect(s.getByRole("group", { name: "Day", exact: true })).toHaveCount(0);
    await expect(s.getByRole("group", { name: "Venue" })).toHaveCount(0);
    await expect(createButton(page)).toBeDisabled();

    const days = s.getByRole("group", { name: "Days you can play" }).getByRole("button");
    await expect(days).toHaveCount(7);
    await days.nth(1).click();
    await days.nth(3).click();
    await expect(createButton(page)).toBeDisabled();

    const times = s.getByRole("group", { name: "Times" });
    await times.getByRole("button", { name: /Evening/ }).click();
    await times.getByRole("button", { name: /Anytime/ }).click();
    await expect(times.getByRole("button", { name: /Evening/ })).toHaveAttribute("aria-pressed", "false");
    await times.getByRole("button", { name: /Afternoon/ }).click();
    await times.getByRole("button", { name: /Evening/ }).click();
    await expect(times.getByRole("button", { name: /Anytime/ })).toHaveAttribute("aria-pressed", "false");
    await expect(createButton(page)).toBeEnabled();

    const body = await createAndReadBody(page);
    expect(body).toMatchObject({
      court: "find_later",
      day: null,
      startTime: null,
      venueId: null,
      timeWindowIds: ["afternoon", "evening"],
    });
    expect(body.candidateDays).toHaveLength(2);
  });

  test("a city without venues takes a typed venue name", async ({ page }) => {
    await openOrganise(page);
    const s = sheet(page);
    await s.getByRole("button", { name: /Cluj-Napoca/ }).click();
    await s.getByRole("radio", { name: "Bucharest" }).click();
    await expect(s.getByRole("button", { name: /Bucharest/ })).toHaveAttribute("aria-expanded", "false");
    await expect(s.getByText("Players and courts in this city")).toBeVisible();
    await s.getByRole("textbox", { name: "Venue" }).fill("Arena Nord");
    await s.getByRole("group", { name: "Day" }).getByRole("button").first().click();
    await s.getByRole("button", { name: "08:00" }).click();
    await radio(s, "Minutes", ":30").click();
    await expect(s.getByRole("button", { name: "08:30" })).toHaveAttribute("aria-pressed", "true");

    const body = await createAndReadBody(page);
    expect(body).toMatchObject({
      cityId: "buc",
      venueId: null,
      customVenueName: "Arena Nord",
      startTime: "08:30",
    });
  });

  test("repeats weekly, opens spots to everyone and asks for approval", async ({ page }) => {
    await openOrganise(page);
    await fillKitGame(page);
    const s = sheet(page);
    await radio(s, "Repeat", "Weekly").click();
    await expect(s.getByText(/^Every \w+ at 19:00\. Your players get the invite each time\.$/)).toBeVisible();

    await expect(s.getByText("Only people with your invite link can join")).toBeVisible();
    await s.getByRole("switch", { name: "Open to everyone" }).click();
    await expect(s.getByText("Anyone on Courtal can ask for the spots below")).toBeVisible();
    const spots = s.getByRole("group", { name: "Open these spots" });
    await expect(spots.getByRole("checkbox")).toHaveCount(4);
    await spots.getByRole("checkbox", { name: /Midfielder/ }).uncheck();

    const approve = s.getByRole("switch", { name: "Approve automatically" });
    await expect(approve).toHaveAttribute("aria-checked", "true");
    await expect(s.getByText("People with your link join straight away")).toBeVisible();
    await approve.click();
    await expect(s.getByText("You approve each person first")).toBeVisible();

    const body = await createAndReadBody(page);
    expect(body).toMatchObject({
      repeat: "weekly",
      openToEveryone: true,
      publicPositionIds: ["gk", "def", "fwd"],
      linkJoin: "approval",
    });
  });

  test("adds people you played with to the first free spot", async ({ page }) => {
    await openOrganise(page);
    const chips = sheet(page).getByRole("group", { name: "Invite people you played with" });
    await chips.getByRole("button", { name: "+ Vlad" }).click();
    await expect(page.getByRole("status")).toHaveText("Vlad invited");
    await expect(chips.getByRole("button", { name: "+ Vlad" })).toHaveCount(0);
    const goalkeeper = sheet(page).getByRole("group", { name: "Goalkeeper" });
    await expect(goalkeeper.getByRole("button", { name: "Remove Vlad" })).toBeVisible();
  });

  test("fits the screen, keeps every control reachable and passes axe", async ({ page }) => {
    await openOrganise(page);
    await expectLayoutOk(page, { within: "dialog[open]" });
    await addName(page, "Defender", "Vlad");
    await sheet(page)
      .getByRole("group", { name: "Defender", exact: true })
      .getByRole("button", { name: "Add player" })
      .first()
      .click();
    await sheet(page).getByRole("switch", { name: "Open to everyone" }).click();
    await radio(sheet(page), "Repeat", "Biweekly").click();
    await expectLayoutOk(page, { within: "dialog[open]" });
    const results = await new AxeBuilder({ page }).include('dialog[data-sheet="organise"]').analyze();
    expect(results.violations).toEqual([]);

    await radio(sheet(page), "Court", "Find one later").click();
    await expectLayoutOk(page, { within: "dialog[open]" });
  });

  test("works with the keyboard", async ({ page }) => {
    await openOrganise(page);
    const add = sheet(page)
      .getByRole("group", { name: "Defender", exact: true })
      .getByRole("button", { name: "Add player" })
      .first();
    await add.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.type("Dan");
    await page.keyboard.press("Enter");
    await expect(sheet(page).getByRole("button", { name: "Remove Dan" })).toBeVisible();
    await sheet(page).getByRole("button", { name: "Remove Dan" }).focus();
    await page.keyboard.press("Enter");
    await expect(sheet(page).getByRole("button", { name: "Remove Dan" })).toHaveCount(0);
  });
});

test.describe("Organise a game with a session the API refuses", () => {
  test("says to sign in when the API refuses", async ({ page }) => {
    // A signed-out visitor never gets this far (they are sent to Welcome), so this is a session the API
    // still refuses after a refresh.
    await page.route("**/api/v1/games", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({
            status: 401,
            contentType: "application/problem+json",
            json: { type: "https://courtal.app/problems/unauthorized", title: "Not signed in", status: 401 },
          })
        : route.fallback(),
    );
    await openOrganise(page);
    await fillKitGame(page);
    await createButton(page).click();
    await expect(page.getByRole("status")).toHaveText("Sign in to create a game.");
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
  });
});

test.describe("Organise a game in Romanian", () => {
  test.use({ locale: "ro-RO" });

  test("shows the sheet in Romanian", async ({ page, baseURL }) => {
    await signIn(page, baseURL);
    await page.goto("/");
    await page.getByRole("button", { name: "Organizează un meci" }).click();
    const s = sheet(page);
    await expect(s.getByRole("heading", { name: "Organizează un meci" })).toBeVisible();
    await expect(
      s.getByRole("group", { name: "Sport" }).getByRole("button", { name: "Fotbal" }),
    ).toBeVisible();
    await expect(s.getByRole("group", { name: "Portar" })).toBeVisible();
    await expect(s.getByRole("switch", { name: "Acceptă automat" })).toHaveAttribute("aria-checked", "true");
    await expect(s.getByRole("button", { name: "Creează meciul" })).toBeDisabled();
  });
});
