import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page, Request } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import { fakePush, pushSeen, setUpNotifications, SUBSCRIPTION } from "./push-fixtures";
import { chooseVenue, setUpVenues } from "./venues-fixtures";

/*
 * The Organise a game sheet (COURTAL-60), against the Prism mock server. Creating a game needs a session:
 * until sign-in exists on the website (COURTAL-54 and 55), the tests set the session cookie the mock checks.
 * The venues come from a stand-in for the venues API (venues-fixtures.ts), which searches as the API does.
 * How the form unlocks part by part and marks what is missing is in guided-forms.spec.ts, and the venue
 * map in venue-map.spec.ts.
 */

const sheet = (page: Page) => page.locator('dialog[data-sheet="organise"]');
const createButton = (page: Page) => sheet(page).getByRole("button", { name: "Create game" });
const venueField = (page: Page) => sheet(page).getByRole("combobox", { name: "Venue" });
/** The controls of a part of the form: disabled while the part is greyed out (guided-forms.spec.ts). */
const part = (page: Page, name: string) =>
  sheet(page).getByRole("group", { name, exact: true }).locator(":scope > fieldset");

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
  await chooseVenue(page, 'dialog[data-sheet="organise"]', "Făg", "Făget Sport Arena");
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

/** Suggestions as the list shows them: each venue with its city (COURTAL-141). */
const inCluj = (...names: string[]) => names.map((name) => `${name} Cluj-Napoca`);

test.describe("Organise a game", () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await signIn(page, baseURL);
    await setUpVenues(page);
  });

  test("creates the game in the screenshots and shows it in the Share sheet", async ({ page }) => {
    await openOrganise(page);
    await expect(part(page, "Day")).toHaveAttribute("disabled", "");
    await fillKitGame(page);
    await expect(sheet(page).getByText("3 of 12 in")).toBeVisible();
    await expect(part(page, "Who can join")).not.toHaveAttribute("disabled");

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

  test("keeps the form after a refresh, until the game is created or the form is cleared (COURTAL-319)", async ({
    page,
  }) => {
    // Fills the form in twice and loads the page three times, which Safari's engine needs longer for.
    test.slow();
    await openOrganise(page);
    const s = sheet(page);
    await expect(s.getByRole("button", { name: "Clear the form" })).toHaveCount(0);
    await fillKitGame(page);
    await page.reload();
    await expect(s).toHaveAttribute("data-state", "open");
    await expect(s.getByRole("button", { name: "Remove Vlad" })).toBeVisible();
    await expect(s.getByRole("button", { name: "19:00" })).toHaveAttribute("aria-pressed", "true");
    await expect(s.getByRole("combobox")).toHaveValue("Făget Sport Arena");
    await expect(s.getByText("We kept what you filled in last time.")).toBeVisible();
    await expectLayoutOk(page, { within: 'dialog[data-sheet="organise"]' });

    await s.getByRole("button", { name: "Clear the form" }).click();
    const question = page.getByRole("alertdialog", { name: "Clear the form?" });
    await question.getByRole("button", { name: "Keep it" }).click();
    await expect(s.getByRole("button", { name: "Remove Vlad" })).toBeVisible();
    await s.getByRole("button", { name: "Clear the form" }).click();
    await question.getByRole("button", { name: "Clear" }).click();
    await expect(s.getByRole("button", { name: "Remove Vlad" })).toHaveCount(0);
    await expect(s.getByText("We kept what you filled in last time.")).toHaveCount(0);
    await page.reload();
    await expect(s).toHaveAttribute("data-state", "open");
    await expect(s.getByRole("combobox")).toHaveValue("");

    // A created game leaves an empty form behind.
    await fillKitGame(page);
    await createAndReadBody(page);
    await expect(page).toHaveURL(/sheet=share/);
    await page.goto("/?sheet=organise");
    await expect(s).toHaveAttribute("data-state", "open");
    await expect(s.getByRole("combobox")).toHaveValue("");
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

  test("adds notes for players, and says when they hold contact details (COURTAL-214)", async ({ page }) => {
    await openOrganise(page);
    const s = sheet(page);
    const notes = s.getByRole("textbox", { name: "Notes for players" });
    // Optional, so they never wait for another part.
    await expect(notes).toBeEnabled();
    await expect(notes).toHaveAccessibleDescription(
      "Optional. Everyone who sees the game can read it. No phone numbers, emails or links.",
    );
    await notes.fill("x".repeat(250));
    await expect(notes).toHaveValue("x".repeat(200));
    await notes.fill("Call me on 0700 000 124");
    await fillKitGame(page);

    // The backend refuses a phone number; the form says so in the page's language.
    await page.route("**/api/v1/games", (route) => {
      const body = route.request().postDataJSON() as { notes: string | null };
      if (route.request().method() !== "POST" || !body.notes?.includes("0700")) return route.fallback();
      return route.fulfill({
        status: 400,
        contentType: "application/problem+json",
        body: JSON.stringify({
          type: "https://courtal.app/problems/validation",
          status: 400,
          errors: [{ field: "notes", message: "Leave out phone numbers." }],
        }),
      });
    });
    await createButton(page).click();
    await expect(s.getByText("Leave out phone numbers, emails and links.")).toBeVisible();
    await expect(notes).toHaveAttribute("aria-invalid", "true");
    await page.waitForTimeout(400);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="organise"]' });

    await notes.fill("No slide tackles.\nBring a light and a dark shirt. ");
    await expect(s.getByText("Leave out phone numbers, emails and links.")).toHaveCount(0);
    const body = await createAndReadBody(page);
    expect(body.notes).toBe("No slide tackles.\nBring a light and a dark shirt.");
  });

  test("a typed place cannot hold a phone number either (COURTAL-367)", async ({ page }) => {
    await openOrganise(page);
    const s = sheet(page);
    await fillKitGame(page);
    const place = s.getByRole("combobox");
    await place.fill("Teren, 0700 000 124");
    await page.route("**/api/v1/games", (route) => {
      const body = route.request().postDataJSON() as { customVenueName: string | null };
      if (route.request().method() !== "POST" || !body.customVenueName?.includes("0700"))
        return route.fallback();
      return route.fulfill({
        status: 400,
        contentType: "application/problem+json",
        body: JSON.stringify({
          type: "https://courtal.app/problems/validation",
          status: 400,
          errors: [{ field: "customVenueName", message: "Leave out phone numbers." }],
        }),
      });
    });
    await createButton(page).click();
    await expect(s.getByText("Leave out phone numbers, emails and links.")).toBeVisible();
    await expect(place).toHaveAttribute("aria-invalid", "true");
    await place.fill("Teren în parc");
    await expect(s.getByText("Leave out phone numbers, emails and links.")).toHaveCount(0);
    const body = await createAndReadBody(page);
    expect(body.customVenueName).toBe("Teren în parc");
  });

  test("tennis has no positions and suggests the tennis venues", async ({ page }) => {
    await openOrganise(page);
    const s = sheet(page);
    await s.getByRole("group", { name: "Sport" }).getByRole("button", { name: "Tennis" }).click();
    await expect(s.getByRole("switch", { name: "Play with positions" })).toHaveCount(0);
    await expect(s.getByText("4 players")).toBeVisible();
    // One letter is enough, and each venue shows its full name. Only venues that host tennis.
    await venueField(page).fill("t");
    await expect(s.getByRole("listbox", { name: "Venues that match" }).getByRole("option")).toHaveText(
      inCluj(
        "Baza Sportivă Unirea",
        "Best Tenis Club",
        "Clubul de Tenis „Enjoy”",
        "Tenis Club „Ciprian Porumb”",
        "Terenuri tenis Clujana",
      ),
    );
  });

  test("finds a venue whatever the case and accents, by its name or its short name", async ({ page }) => {
    await openOrganise(page);
    const s = sheet(page);
    const options = s.getByRole("listbox", { name: "Venues that match" }).getByRole("option");
    await expect(venueField(page)).toHaveAttribute("aria-expanded", "false");

    await venueField(page).fill("FAG");
    await expect(options).toHaveText(inCluj("Făget Sport Arena"));
    await expect(venueField(page)).toHaveAttribute("aria-expanded", "true");
    await venueField(page).fill("cmc");
    await expect(options).toHaveText(inCluj("CMC, teren sintetic"));
    // Football is chosen: a tennis club is not suggested.
    await venueField(page).fill("enjoy");
    await expect(options).toHaveCount(0);
    await expect(venueField(page)).toHaveAttribute("aria-expanded", "false");

    await venueField(page).fill("uni");
    await options.filter({ hasText: "Baza Sportivă Unirea" }).click();
    await expect(venueField(page)).toHaveValue("Baza Sportivă Unirea");
    await expect(options).toHaveCount(0);
    // The field still has the focus, and Day is open now.
    await expect(venueField(page)).toBeFocused();
    await expect(part(page, "Day")).not.toHaveAttribute("disabled");

    await s.getByRole("group", { name: "Day" }).getByRole("button").nth(1).click();
    await s.getByRole("button", { name: "19:00" }).click();
    expect(await createAndReadBody(page)).toMatchObject({ venueId: "unirea", customVenueName: null });
  });

  test("chooses a suggestion with the keyboard, and Escape puts the suggestions away", async ({ page }) => {
    await openOrganise(page);
    const s = sheet(page);
    const options = s.getByRole("listbox", { name: "Venues that match" }).getByRole("option");
    await venueField(page).focus();
    await page.keyboard.type("e");
    await expect(options).toHaveText(
      inCluj("Baza Sportivă Unirea", "CMC, teren sintetic", "Făget Sport Arena"),
    );
    await expect(options.and(s.locator('[aria-selected="true"]'))).toHaveCount(0);

    await page.keyboard.press("ArrowDown");
    await expect(options.nth(0)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowUp");
    await expect(options.nth(2)).toHaveAttribute("aria-selected", "true");
    const marked = await options.nth(2).getAttribute("id");
    await expect(venueField(page)).toHaveAttribute("aria-activedescendant", marked!);

    // Escape closes the suggestions only: the sheet stays, with what was typed.
    await page.keyboard.press("Escape");
    await expect(options).toHaveCount(0);
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
    await expect(venueField(page)).toHaveValue("e");

    // The next letter brings them back.
    await page.keyboard.type("n");
    await expect(options).toHaveText(inCluj("CMC, teren sintetic", "Făget Sport Arena"));
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(venueField(page)).toHaveValue("Făget Sport Arena");
    await expect(options).toHaveCount(0);
    await expect(venueField(page)).toBeFocused();
  });

  test("keeps a place that is not in the list, and drops a chosen venue when the sport changes", async ({
    page,
  }) => {
    await openOrganise(page);
    const s = sheet(page);
    await chooseVenue(page, 'dialog[data-sheet="organise"]', "unirea", "Baza Sportivă Unirea");
    // Unirea hosts tennis too, so it stays; it does not host padel.
    await s.getByRole("group", { name: "Sport" }).getByRole("button", { name: "Tennis" }).click();
    await expect(venueField(page)).toHaveValue("Baza Sportivă Unirea");
    await s.getByRole("group", { name: "Sport" }).getByRole("button", { name: "Padel" }).click();
    await expect(venueField(page)).toHaveValue("");
    await expect(part(page, "Day")).toHaveAttribute("disabled", "");

    await venueField(page).fill("Behind the school");
    await expect(s.getByRole("option")).toHaveCount(0);
    await expect(part(page, "Day")).not.toHaveAttribute("disabled");
    // A typed place is not tied to a sport.
    await s.getByRole("group", { name: "Sport" }).getByRole("button", { name: "Football" }).click();
    await expect(venueField(page)).toHaveValue("Behind the school");
    await s.getByRole("group", { name: "Day" }).getByRole("button").nth(1).click();
    await s.getByRole("button", { name: "19:00" }).click();
    expect(await createAndReadBody(page)).toMatchObject({
      venueId: null,
      customVenueName: "Behind the school",
    });
  });

  test("Find one later replaces the day and time with days and time windows", async ({ page }) => {
    await openOrganise(page);
    const s = sheet(page);
    await radio(s, "Court", "Find one later").click();
    await expect(s.getByText("Players pick from your times. Book once it fills.")).toBeVisible();
    await expect(s.getByRole("group", { name: "Day", exact: true })).toHaveCount(0);
    await expect(s.getByRole("group", { name: "Venue" })).toHaveCount(0);
    await expect(part(page, "Times")).toHaveAttribute("disabled", "");

    const days = s.getByRole("group", { name: "Days you can play" }).getByRole("button");
    await expect(days).toHaveCount(7);
    await days.nth(1).click();
    await days.nth(3).click();
    await expect(part(page, "Who can join")).toHaveAttribute("disabled", "");

    const times = s.getByRole("group", { name: "Times" });
    await times.getByRole("button", { name: /Evening/ }).click();
    await times.getByRole("button", { name: /Anytime/ }).click();
    await expect(times.getByRole("button", { name: /Evening/ })).toHaveAttribute("aria-pressed", "false");
    await times.getByRole("button", { name: /Afternoon/ }).click();
    await times.getByRole("button", { name: /Evening/ }).click();
    await expect(times.getByRole("button", { name: /Anytime/ })).toHaveAttribute("aria-pressed", "false");
    await expect(part(page, "Who can join")).not.toHaveAttribute("disabled");
    // The open games are listed by day and hour, so it says when strangers can ask (COURTAL-385).
    const everyone = s.getByRole("switch", { name: "Open to everyone" });
    await everyone.click();
    await expect(
      s.getByText("Once you pick the court and time, anyone on Courtal can ask for the spots below"),
    ).toBeVisible();
    await everyone.click();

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
    // Where opens the place search (decision D5, COURTAL-140).
    await page.route("**/api/v1/places?*", (route) =>
      route.fulfill({
        json: {
          items: [
            {
              id: "buc",
              name: "București",
              kind: "municipality",
              county: "București",
              cityId: "buc",
              cityName: "București",
            },
          ],
        },
      }),
    );
    await s.getByRole("button", { name: /Cluj-Napoca/ }).click();
    await s.getByRole("searchbox", { name: "Town or commune" }).fill("bucu");
    await s.getByRole("button", { name: /^București/ }).click();
    await expect(s.getByRole("button", { name: /Bucharest/ })).toHaveAttribute("aria-expanded", "false");
    await expect(s.getByText("Players and courts in this city")).toBeVisible();
    await venueField(page).fill("Arena Nord");
    await expect(s.getByRole("option")).toHaveCount(0);
    await s.getByRole("group", { name: "Day" }).getByRole("button").nth(1).click();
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

  test("creates a weekly game for a group, whose members sign up each time (COURTAL-161)", async ({
    page,
  }) => {
    await page.route("**/api/v1/me/groups", (route) =>
      route.fulfill({
        json: [
          {
            id: "6b1f0c2e-8a4d-4f3b-9c7e-2d5a8b1c4e6f",
            name: "Fotbal de joi",
            sportId: "football",
            cityId: "cluj",
            memberCount: 14,
            myRole: "organiser",
            waitingRequests: 0,
          },
          {
            id: "7c2a1d3f-9b5e-4a4c-8d8f-3e6b9c2d5f7a",
            name: "Volei de joi",
            sportId: "volleyball",
            cityId: "cluj",
            memberCount: 8,
            myRole: "organiser",
            waitingRequests: 0,
          },
          {
            id: "8d3b2e4a-0c6f-4b5d-9e0a-4f7c0d3e6a8b",
            name: "Tenis cu Vlad",
            sportId: "football",
            cityId: "cluj",
            memberCount: 4,
            myRole: "member",
            waitingRequests: 0,
          },
        ],
      }),
    );
    await openOrganise(page);
    await fillKitGame(page);
    const s = sheet(page);
    // Only the groups you organise, of the game's sport.
    const groups = s.getByRole("group", { name: "For a group" });
    await expect(groups.getByRole("button")).toHaveText(["Fotbal de joi"]);
    await groups.getByRole("button", { name: "Fotbal de joi" }).click();
    await expect(groups.getByRole("button", { name: "Fotbal de joi" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await radio(s, "Repeat", "Weekly").click();
    await expect(s.getByText(/^Every \w+ at 19:00\. Your group signs up each time\.$/)).toBeVisible();
    // A group's game uses the group's late time (COURTAL-192).
    await expect(s.getByRole("group", { name: "Cancelling is late" })).toHaveCount(0);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="organise"]' });

    const body = await createAndReadBody(page);
    expect(body).toMatchObject({
      groupId: "6b1f0c2e-8a4d-4f3b-9c7e-2d5a8b1c4e6f",
      repeat: "weekly",
      court: "have",
    });
  });

  test("sets when cancelling is late, none by default (COURTAL-192)", async ({ page }) => {
    await openOrganise(page);
    await fillKitGame(page);
    const s = sheet(page);
    const late = s.getByRole("group", { name: "Cancelling is late" });
    await expect(late.getByRole("button", { name: "No late time" })).toHaveAttribute("aria-pressed", "true");
    await expect(s.getByText("Players can leave any time without it counting as late.")).toBeVisible();
    await late.getByRole("button", { name: "24 h before" }).click();
    await expect(late.getByRole("button", { name: "24 h before" })).toHaveAttribute("aria-pressed", "true");
    await expect(
      s.getByText("Players who leave less than 24 hours before the start show as Left late, to you only."),
    ).toBeVisible();
    await expectLayoutOk(page, { within: 'dialog[data-sheet="organise"]' });
    const body = await createAndReadBody(page);
    expect(body).toMatchObject({ lateCancelHours: 24 });
  });

  test("sends no late time when none is picked", async ({ page }) => {
    await openOrganise(page);
    await fillKitGame(page);
    const body = await createAndReadBody(page);
    expect(body.lateCancelHours).toBeNull();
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

  test("does not offer the hours of today that have passed (COURTAL-403)", async ({ page }) => {
    // 17:15 in Cluj.
    await page.clock.setFixedTime(new Date("2026-12-10T15:15:00Z"));
    await openOrganise(page);
    const s = sheet(page);
    await venueField(page).fill("uni");
    await s.getByRole("option").filter({ hasText: "Baza Sportivă Unirea" }).click();
    await s.getByRole("group", { name: "Day" }).getByRole("button").first().click();
    await expect(s.getByRole("button", { name: "16:00" })).toBeDisabled();
    await s.getByRole("button", { name: "17:00" }).click();
    await expect(s.getByRole("button", { name: "17:30" })).toHaveAttribute("aria-pressed", "true");
    await s.getByRole("group", { name: "Day" }).getByRole("button").nth(1).click();
    await expect(s.getByRole("button", { name: "16:00" })).toBeEnabled();
  });

  test("fits the screen, keeps every control reachable and passes axe", async ({ page }) => {
    await openOrganise(page);
    await expectLayoutOk(page, { within: "dialog[open]" });
    // With the suggestions open under the venue field.
    await venueField(page).fill("e");
    await expect(sheet(page).getByRole("option")).toHaveCount(3);
    await expectLayoutOk(page, { within: "dialog[open]" });
    let results = await new AxeBuilder({ page }).include('dialog[data-sheet="organise"]').analyze();
    expect(results.violations).toEqual([]);
    await sheet(page).getByRole("option", { name: "Făget Sport Arena" }).click();
    await sheet(page).getByRole("group", { name: "Day" }).getByRole("button").nth(1).click();
    await sheet(page).getByRole("button", { name: "19:00" }).click();
    await addName(page, "Defender", "Vlad");
    await sheet(page)
      .getByRole("group", { name: "Defender", exact: true })
      .getByRole("button", { name: "Add player" })
      .first()
      .click();
    await sheet(page).getByRole("switch", { name: "Open to everyone" }).click();
    await radio(sheet(page), "Repeat", "Biweekly").click();
    await expectLayoutOk(page, { within: "dialog[open]" });
    results = await new AxeBuilder({ page }).include('dialog[data-sheet="organise"]').analyze();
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

test.describe("Organise a game when no answer comes", () => {
  test("sends the same game again with the same key, and a changed one with another", async ({ page }) => {
    const keys: string[] = [];
    await page.route("**/api/v1/games", (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      keys.push((route.request().postDataJSON() as { requestKey: string }).requestKey);
      return route.abort();
    });
    await setUpVenues(page);
    await openOrganise(page);
    await fillKitGame(page);
    for (const times of [1, 2]) {
      await createButton(page).click();
      await expect.poll(() => keys.length).toBe(times);
      await expect(createButton(page)).toBeEnabled();
    }
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(keys[1]).toBe(keys[0]);
    await sheet(page).getByRole("button", { name: "20:00" }).click();
    await createButton(page).click();
    await expect.poll(() => keys.length).toBe(3);
    expect(keys[2]).not.toBe(keys[0]);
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
    await setUpVenues(page);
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
    // The parts wait for one another in Romanian too.
    await expect(
      s.getByRole("group", { name: "Zi", exact: true }).locator(":scope > fieldset"),
    ).toHaveAttribute("disabled", "");
    await expect(s.getByText("Alege mai întâi locația.")).toBeVisible();
    await expect(s.getByRole("combobox", { name: "Locație" })).toBeVisible();
  });
});
