import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import { ACCEPTED_ID, ME, REQUESTED_ID, setUpProfile } from "./profile-fixtures";

/*
 * The Profile tab (COURTAL-90), with the kit's sample profile from profile-fixtures.ts. Until sign-in exists on
 * the website (COURTAL-54 and 55), the tests set the session cookie.
 */

const toast = (page: Page) => page.getByRole("status");
const levelCard = (page: Page) => page.getByRole("region", { name: "Level" });
const gamesSection = (page: Page) => page.getByRole("region", { name: "Your games" });
const historySection = (page: Page) => page.getByRole("region", { name: "History" });
const settings = (page: Page) => page.getByRole("region", { name: "Settings" });
const segment = (section: ReturnType<typeof gamesSection>, name: string) =>
  section.getByRole("radio", { name, exact: true });

/** Waits for an open sheet's animation to end, as the centred dialog on desktop grows from 96%. */
async function settled(page: Page, name: string) {
  await page.waitForFunction(
    (selector) =>
      document
        .querySelector(selector)
        ?.getAnimations({ subtree: true })
        .every((animation) => animation.playState === "finished") ?? false,
    `dialog[data-sheet="${name}"]`,
  );
}

async function openProfile(page: Page) {
  await page.goto("/profile");
  await expect(page.getByRole("heading", { level: 1, name: "Profile" })).toBeAttached();
  // Everything has arrived once the games and the history show.
  await expect(gamesSection(page).getByRole("listitem").first()).toBeVisible();
  await expect(historySection(page).getByRole("listitem").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Badges" }).getByRole("listitem")).toHaveCount(6);
  await expect(levelCard(page).getByRole("button", { name: /^Tennis/ })).toBeVisible();
  await expect(page.locator("main ul").first()).not.toHaveAttribute("aria-busy");
}

test.describe("Profile tab", () => {
  test("shows your name, numbers, level and badges, as in the screenshot", async ({ page, baseURL }) => {
    await setUpProfile(page, baseURL);
    await openProfile(page);

    await expect(page.getByText("Iarina", { exact: true })).toBeVisible();
    await expect(page.getByText("Cluj-Napoca")).toBeVisible();
    const stats = page.locator("main ul").first().getByRole("listitem");
    await expect(stats).toHaveText(["5Games played", "2Organised", "9New players"]);

    await expect(levelCard(page).getByRole("button")).toHaveText([
      /^TennisIntermediate3 games played/,
      /^FootballBeginner1 game played/,
      /^PadelBeginner1 game played/,
      /Add a sport/,
    ]);
    await expect(levelCard(page).getByRole("button").first()).toHaveAccessibleName(
      /^Tennis ?Intermediate ?3 games played ?Change your level$/,
    );

    const badges = page.getByRole("region", { name: "Badges" });
    await expect(badges.getByText("4 of 6 earned")).toBeVisible();
    await expect(badges.getByRole("listitem")).toHaveCount(6);
    await expect(badges.getByRole("listitem").first()).toContainText("First game, earned 14 Nov");
    await expect(badges.getByRole("listitem").nth(4)).toContainText("5 games with new people, 4 of 5");
    await expect(badges.locator("li[data-earned]")).toHaveCount(4);

    await expectLayoutOk(page);
    // The tab bar's glass takes the colours under it, which fails contrast falsely at 200% zoom.
    const results = await new AxeBuilder({ page }).exclude('nav[aria-label="Main"]').analyze();
    expect(results.violations).toEqual([]);
  });

  test("lists the games you joined and organise, with what you can do", async ({ page, baseURL }) => {
    await setUpProfile(page, baseURL);
    await openProfile(page);
    const games = gamesSection(page);

    await expect(segment(games, "Joined")).toBeChecked();
    await expect(games.getByRole("listitem")).toHaveCount(2);
    await expect(games.getByRole("listitem").first()).toContainText(
      "DEC11Tennis doubles at 19:00Terenuri tenis ClujanaConfirmed",
    );
    await expect(games.getByRole("button", { name: "Leave Tennis doubles at 19:00" })).toBeVisible();
    await expect(games.getByRole("listitem").nth(1)).toContainText("Waiting for Andrei");
    await expect(
      games.getByRole("button", { name: "Cancel your request for Tennis singles at 10:00" }),
    ).toBeVisible();

    await segment(games, "Organised").click();
    await expect(games.getByRole("listitem")).toHaveCount(2);
    await expect(games.getByRole("listitem").first()).toContainText(
      "DEC12Football 6v6 at 19:00Făget Sport Arena, 3 of 12 players2 requests waiting",
    );
    // "Find one later": the first day it could be on from today, no time and no court yet.
    await expect(games.getByRole("listitem").nth(1)).toContainText(
      "DEC13Volleyball 6v6No court yet, 2 of 12 playersOpen",
    );
    await expectLayoutOk(page);

    // Manage and the row itself open the game's sheet: the organiser sheet for your own game.
    const gameSheet = page.locator('dialog[data-sheet="game"]');
    await games.getByRole("button", { name: "Manage Football 6v6 at 19:00" }).click();
    await expect(page).toHaveURL(/[?&]sheet=game(:|%3A)[0-9a-f-]{36}/);
    await expect(gameSheet).toHaveAttribute("data-state", "open");
    await page.keyboard.press("Escape");
    await expect(gameSheet).toBeHidden();
    await games.getByRole("button", { name: /^Football 6v6 at 19:00 Făget/ }).click();
    await expect(gameSheet).toHaveAttribute("data-state", "open");
  });

  test("cancels a request, and leaves a game after asking", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL);
    await openProfile(page);
    const games = gamesSection(page);

    await games.getByRole("button", { name: "Cancel your request for Tennis singles at 10:00" }).click();
    await expect(toast(page)).toHaveText("Request cancelled");
    await expect(games.getByRole("listitem")).toHaveCount(1);
    expect(server.writes).toEqual([
      { method: "DELETE", path: `/api/v1/games/${REQUESTED_ID}/my-spot`, body: null },
    ]);
    // The rest of the page stayed as it was.
    await expect(historySection(page).getByRole("listitem").first()).toBeVisible();

    await games.getByRole("button", { name: "Leave Tennis doubles at 19:00" }).click();
    const dialog = page.getByRole("alertdialog", { name: "Leave this game?" });
    await expect(dialog).toContainText("Mara gets a message and your spot opens up.");
    await expectLayoutOk(page, { within: 'dialog[role="alertdialog"]' });
    await dialog.getByRole("button", { name: "Stay" }).click();
    await expect(dialog).toBeHidden();
    expect(server.writes).toHaveLength(1);

    await games.getByRole("button", { name: "Leave Tennis doubles at 19:00" }).click();
    await dialog.getByRole("button", { name: "Leave", exact: true }).click();
    await expect(toast(page)).toHaveText("You left the game");
    await expect(games.getByText("No games yet. Find one on Home.")).toBeVisible();
    expect(server.writes[1]).toEqual({
      method: "DELETE",
      path: `/api/v1/games/${ACCEPTED_ID}/my-spot`,
      body: null,
    });
  });

  test("says so when leaving does not work", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL);
    await openProfile(page);
    server.failWrites = true;
    await gamesSection(page)
      .getByRole("button", { name: "Cancel your request for Tennis singles at 10:00" })
      .click();
    await expect(toast(page)).toHaveText("That did not work. Try again.");
    await expect(gamesSection(page).getByRole("listitem")).toHaveCount(2);
  });

  test("keeps the page while your games load again, and loads nothing else", async ({ page, baseURL }) => {
    await setUpProfile(page, baseURL);
    await openProfile(page);
    const games = gamesSection(page);

    // From here on, the list of joined games takes a while, and every request is counted.
    const loaded: string[] = [];
    const list = Promise.withResolvers<void>();
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (request.method() === "GET" && url.pathname.startsWith("/api/v1/me")) loaded.push(url.pathname);
    });
    await page.route("**/api/v1/me/games?*", async (route) => {
      await list.promise;
      await route.fallback();
    });

    await games.getByRole("button", { name: "Cancel your request for Tennis singles at 10:00" }).click();
    await expect(toast(page)).toHaveText("Request cancelled");
    // The row goes at once; the other game, the numbers and the history never leave the page.
    await expect(games.getByRole("listitem")).toHaveCount(1);
    await expect(games.getByRole("button", { name: "Leave Tennis doubles at 19:00" })).toBeVisible();
    await expect(page.locator("main ul").first().getByRole("listitem").first()).toHaveText("5Games played");
    await expect(historySection(page).getByRole("listitem").first()).toBeVisible();
    await expect(page.getByRole("region", { name: "Badges" }).getByRole("listitem")).toHaveCount(6);

    list.resolve();
    await expect.poll(() => loaded).toEqual(["/api/v1/me/games"]);
    await expect(games.getByRole("listitem")).toHaveCount(1);
  });

  test("sends one request when Cancel is tapped twice", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL);
    await openProfile(page);
    const answer = Promise.withResolvers<void>();
    await page.route(/\/my-spot$/, async (route) => {
      await answer.promise;
      await route.fallback();
    });
    const cancel = gamesSection(page).getByRole("button", {
      name: "Cancel your request for Tennis singles at 10:00",
    });
    await cancel.click();
    await expect(cancel).toBeDisabled();
    await cancel.dispatchEvent("click");
    answer.resolve();
    await expect(toast(page)).toHaveText("Request cancelled");
    expect(server.writes).toHaveLength(1);
  });

  test("asks before leaving when the request was accepted in the meantime", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL);
    await openProfile(page);
    const games = gamesSection(page);
    // The organiser accepts after the page loaded: the row still says Cancel.
    server.joined = server.joined.map((game) =>
      game.id === REQUESTED_ID ? { ...game, myStatus: "accepted" } : game,
    );

    await games.getByRole("button", { name: "Cancel your request for Tennis singles at 10:00" }).click();
    const dialog = page.getByRole("alertdialog", { name: "Leave this game?" });
    await expect(dialog).toContainText("Andrei gets a message and your spot opens up.");
    expect(server.writes).toHaveLength(0);
    // The row now reads as it is.
    await expect(games.getByRole("listitem").nth(1)).toContainText("Confirmed");

    await dialog.getByRole("button", { name: "Stay" }).click();
    await expect(games.getByRole("listitem")).toHaveCount(2);
    expect(server.writes).toHaveLength(0);

    await games.getByRole("button", { name: "Leave Tennis singles at 10:00" }).click();
    await dialog.getByRole("button", { name: "Leave", exact: true }).click();
    await expect(toast(page)).toHaveText("You left the game");
    await expect(games.getByRole("listitem")).toHaveCount(1);
    expect(server.writes).toHaveLength(1);
  });

  test("takes a game off the list when there is nothing left to cancel or leave", async ({
    page,
    baseURL,
  }) => {
    const server = await setUpProfile(page, baseURL);
    await openProfile(page);
    const games = gamesSection(page);
    // The game was cancelled after the page loaded.
    await page.route(/\/my-spot$/, (route) =>
      route.fulfill({
        status: 409,
        contentType: "application/problem+json",
        json: { type: "https://courtal.app/problems/game-cancelled", title: "Game cancelled", status: 409 },
      }),
    );
    server.joined = server.joined.filter((game) => game.id !== ACCEPTED_ID);

    await games.getByRole("button", { name: "Leave Tennis doubles at 19:00" }).click();
    await page
      .getByRole("alertdialog", { name: "Leave this game?" })
      .getByRole("button", { name: "Leave", exact: true })
      .click();
    await expect(toast(page)).toHaveText("That game is no longer in your games.");
    await expect(games.getByRole("listitem")).toHaveCount(1);
    await expect(games.getByRole("listitem").first()).toContainText("Waiting for Andrei");
  });

  test("says so when your profile cannot be loaded, or you are signed out", async ({ page, baseURL }) => {
    await setUpProfile(page, baseURL);
    let status = 500;
    await page.route(/\/api\/v1\/me$/, (route) =>
      route.fulfill({ status, contentType: "application/problem+json", json: { status } }),
    );
    await page.goto("/profile");
    await expect(page.getByText("Your profile could not be loaded.")).toBeVisible();
    await expect(page.getByRole("region", { name: "Settings" })).toHaveCount(0);
    await expectLayoutOk(page);

    status = 401;
    await page.reload();
    await expect(page.getByText("Sign in to see your profile.")).toBeVisible();
  });

  test("loads every page of your history", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL);
    const asked: (string | null)[] = [];
    await page.route("**/api/v1/me/history?*", (route) => {
      const cursor = new URL(route.request().url()).searchParams.get("cursor");
      asked.push(cursor);
      return route.fulfill({
        json: cursor
          ? { items: server.history.slice(1), nextCursor: null }
          : { items: server.history.slice(0, 1), nextCursor: "page-2" },
      });
    });
    await openProfile(page);
    await expect(historySection(page).getByRole("listitem")).toHaveCount(server.history.length);
    expect(asked).toEqual([null, "page-2"]);
  });

  test("shows past games you played or organised", async ({ page, baseURL }) => {
    await setUpProfile(page, baseURL);
    await openProfile(page);
    const history = historySection(page);

    await expect(segment(history, "Played")).toBeChecked();
    await expect(history.getByRole("listitem")).toHaveCount(5);
    await expect(history.getByRole("listitem").first()).toContainText(
      "Tennis doublesSat 28 NovTerenuri tenis Clujana4 players, 2 new to you",
    );
    await expect(history.getByRole("listitem").nth(1)).toContainText("Organised by you, 3 new to you");

    await segment(history, "Organised").click();
    await expect(history.getByRole("listitem")).toHaveCount(2);
    await expect(history.getByRole("listitem").first()).toContainText("Full, 12 of 12 players");
    await expect(history.getByRole("listitem").nth(1)).toContainText("3 of 4 players");
  });

  test("says when you have no games yet", async ({ page, baseURL }) => {
    await setUpProfile(page, baseURL, { joined: [], organised: [], history: [] });
    await page.goto("/profile");
    const games = gamesSection(page);
    await expect(games.getByText("No games yet. Find one on Home.")).toBeVisible();
    await segment(games, "Organised").click();
    await expect(games.getByText("You have not organised a game yet.")).toBeVisible();
    const history = historySection(page);
    await expect(history.getByText("Your past games show up here once they end.")).toBeVisible();
    await segment(history, "Organised").click();
    await expect(history.getByText("Games you organised show up here once they end.")).toBeVisible();
    await expectLayoutOk(page);
  });

  test("changes your level with a tap, as in the prototype", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL);
    await openProfile(page);
    const tennis = levelCard(page).getByRole("button", { name: /^Tennis/ });

    await tennis.click();
    await expect(tennis).toHaveText(/^TennisAdvanced/);
    await expect.poll(() => server.writes.length).toBe(1);
    expect(server.writes[0]).toEqual({
      method: "PUT",
      path: "/api/v1/me/sports",
      body: {
        sports: [
          { sportId: "tennis", levelId: "adv", preferredPositionId: null },
          { sportId: "football", levelId: "beg", preferredPositionId: null },
          { sportId: "padel", levelId: "beg", preferredPositionId: null },
        ],
      },
    });
    await tennis.click();
    await expect(tennis).toHaveText(/^TennisBeginner/);
  });

  test("puts your level back when it cannot be saved", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL);
    await openProfile(page);
    server.failWrites = true;
    const tennis = levelCard(page).getByRole("button", { name: /^Tennis/ });
    await tennis.click();
    await expect(toast(page)).toHaveText("Your sports could not be saved. Try again.");
    await expect(tennis).toHaveText(/^TennisIntermediate/);
  });

  test("adds a sport, which then invites you to set your level", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL);
    await openProfile(page);

    await levelCard(page).getByRole("button", { name: "Add a sport" }).click();
    const sheet = page.locator('dialog[data-sheet="profile-sport"]');
    await expect(sheet).toHaveAttribute("data-state", "open");
    await expect(page).toHaveURL(/\?sheet=profile-sport$/);
    await expect(sheet.getByRole("button", { name: "Volleyball" })).toBeVisible();
    await expect(sheet.getByRole("button", { name: /^(Tennis|Football|Padel)/ })).toHaveCount(0);
    await settled(page, "profile-sport");
    await expectLayoutOk(page, { within: 'dialog[data-sheet="profile-sport"]' });

    await sheet.getByRole("button", { name: "Volleyball" }).click();
    await expect(sheet).toHaveCount(0);
    const volleyball = levelCard(page).getByRole("button", { name: /^Volleyball/ });
    await expect(volleyball).toHaveText(/^VolleyballSet your levelNo games yetChange your level$/);
    expect(server.writes[0].body).toEqual({
      sports: [...ME.sports, { sportId: "volleyball", levelId: null, preferredPositionId: null }],
    });

    await volleyball.click();
    await expect(volleyball).toHaveText(/^VolleyballBeginnerNo games yetChange your level$/);
  });

  test("changes your name", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL);
    await openProfile(page);

    await page.getByRole("button", { name: "Change your name" }).click();
    const sheet = page.locator('dialog[data-sheet="profile-name"]');
    await expect(sheet).toHaveAttribute("data-state", "open");
    const field = sheet.getByRole("textbox", { name: "Name" });
    await expect(field).toHaveValue("Iarina");
    await expect(field).toHaveAccessibleDescription("Other players see this name.");
    await settled(page, "profile-name");
    await expectLayoutOk(page, { within: 'dialog[data-sheet="profile-name"]' });

    await field.fill("  ");
    await expect(sheet.getByRole("button", { name: "Save" })).toBeDisabled();
    await field.fill("Iri");
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect(toast(page)).toHaveText("Name changed");
    await expect(sheet).toHaveCount(0);
    await expect(page.getByText("Iri", { exact: true })).toBeVisible();
    expect(server.writes).toEqual([{ method: "PATCH", path: "/api/v1/me", body: { firstName: "Iri" } }]);
  });

  test("keeps the name sheet open when the name cannot be saved", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL);
    await openProfile(page);
    server.failWrites = true;
    await page.getByRole("button", { name: "Change your name" }).click();
    const sheet = page.locator('dialog[data-sheet="profile-name"]');
    await sheet.getByRole("textbox", { name: "Name" }).fill("Iri");
    await sheet.getByRole("button", { name: "Save" }).press("Enter");
    await expect(toast(page)).toHaveText("Your name could not be saved. Try again.");
    await expect(sheet).toHaveAttribute("data-state", "open");
  });

  test("opens notification settings later, and asks before deleting your account", async ({
    page,
    baseURL,
  }) => {
    const server = await setUpProfile(page, baseURL);
    await openProfile(page);

    await expect(settings(page).getByRole("button")).toHaveText([
      "Notifications",
      "Delete account",
      "Sign out",
    ]);
    await settings(page).getByRole("button", { name: "Notifications" }).click();
    await expect(toast(page)).toHaveText("This screen is being built.");

    await settings(page).getByRole("button", { name: "Delete account" }).click();
    const dialog = page.getByRole("alertdialog", { name: "Delete your account?" });
    await expect(dialog).toContainText(
      "Your profile, badges and history are deleted. This cannot be undone.",
    );
    await expect(dialog.getByRole("button", { name: "Keep it" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    expect(server.writes).toEqual([]);

    await settings(page).getByRole("button", { name: "Delete account" }).click();
    await dialog.getByRole("button", { name: "Delete account" }).click();
    await expect(page).toHaveURL(/\/welcome$/);
    expect(server.writes).toEqual([{ method: "DELETE", path: "/api/v1/me?confirm=true", body: null }]);
  });

  test("signs you out", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL);
    await openProfile(page);
    await settings(page).getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/welcome$/);
    expect(server.writes).toEqual([{ method: "POST", path: "/api/v1/auth/sign-out", body: null }]);
  });

  test("stays when signing out does not work", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL);
    await openProfile(page);
    server.failWrites = true;
    await settings(page).getByRole("button", { name: "Sign out" }).click();
    await expect(toast(page)).toHaveText("You could not be signed out. Try again.");
    await expect(page).toHaveURL(/\/profile$/);
  });

  test("works with the keyboard", async ({ page, baseURL }) => {
    await setUpProfile(page, baseURL);
    await openProfile(page);
    await page.getByRole("button", { name: "Change your name" }).focus();
    await page.keyboard.press("Enter");
    const sheet = page.locator('dialog[data-sheet="profile-name"]');
    await expect(sheet).toHaveAttribute("data-state", "open");
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Change your name" })).toBeFocused();

    const games = gamesSection(page);
    await segment(games, "Joined").focus();
    await page.keyboard.press("ArrowRight");
    await expect(segment(games, "Organised")).toBeChecked();
    await expect(segment(games, "Organised")).toBeFocused();
  });

  test.describe("in a Romanian browser", () => {
    test.use({ locale: "ro-RO" });

    test("shows the profile in Romanian", async ({ page, baseURL }) => {
      await setUpProfile(page, baseURL, { language: "ro" });
      await page.goto("/profile");
      await expect(page.getByRole("heading", { level: 1, name: "Profil" })).toBeAttached();
      await expect(page.getByText("Meciuri jucate", { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: /^Tenis ?Mediu ?3 meciuri jucate/ })).toBeVisible();
      await expect(page.getByText("4 din 6 câștigate")).toBeVisible();
      await expect(page.getByText("Primul meci, câștigată pe 14 nov")).toBeAttached();
      await expect(page.getByText("Tennis doubles la 19:00")).toBeVisible();
      await expect(page.getByText("Aștepți răspunsul lui Andrei")).toBeVisible();
      await expect(page.getByText("4 jucători, 2 noi pentru tine")).toBeVisible();
      await expect(page.getByRole("button", { name: "Ieși din cont" })).toBeVisible();
      await expectLayoutOk(page);
    });
  });
});
