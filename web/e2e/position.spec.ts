import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import { NEW_SHAPE_FOOTBALL } from "./level-fixtures";
import { ME, profileLoaded, setUpProfile } from "./profile-fixtures";

/*
 * The preferred position per sport (COURTAL-195): set in Profile, kept after a level survey and after adding
 * a sport, and picked for you on the game sheet when it is open.
 */

const SHEET = 'dialog[data-sheet="profile-position"]';
const sheetOf = (page: Page) => page.locator(SHEET);
const card = (page: Page) => page.getByRole("region", { name: "Preferred position" });
const row = (page: Page, sport: string) => card(page).getByRole("button", { name: new RegExp(`^${sport}`) });

/** Waits for the sheet's opening animation to end. */
async function settled(page: Page, selector = SHEET) {
  await expect(page.locator(selector)).toHaveAttribute("data-state", "open");
  await page.waitForFunction(
    (s) =>
      document
        .querySelector(s)
        ?.getAnimations({ subtree: true })
        .every((animation) => animation.playState === "finished") ?? false,
    selector,
  );
}

/** Sets a sport's position in Profile. */
async function choose(page: Page, sport: string, position: string) {
  await row(page, sport).click();
  await settled(page);
  await sheetOf(page).getByRole("radio", { name: position }).check();
  await sheetOf(page).getByRole("button", { name: "Save" }).click();
  await expect(sheetOf(page)).toHaveCount(0);
}

/** Takes football's survey with one answer for each question, from Profile's Level card. */
async function takeFootballSurvey(page: Page, answers: string[]) {
  await page
    .getByRole("region", { name: "Level" })
    .getByRole("button", { name: /^Football/ })
    .click();
  const survey = page.locator('dialog[data-sheet="level"]');
  await settled(page, 'dialog[data-sheet="level"]');
  await survey.getByRole("button", { name: "Start" }).click();
  for (const [i, answer] of answers.entries()) {
    await survey.getByRole("radio", { name: answer }).check();
    await survey.getByRole("button", { name: i < answers.length - 1 ? "Next" : "See your level" }).click();
  }
  await survey.getByRole("button", { name: "Done" }).click();
  await expect(survey).toHaveCount(0);
}

test.describe("Preferred position", () => {
  test("is set in Profile for each sport that has positions", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL);
    await page.goto("/profile");
    await profileLoaded(page);
    // Tennis has no positions.
    await expect(card(page).getByRole("button")).toHaveText([
      /^Football\s*No preference$/,
      /^Padel\s*No preference$/,
    ]);
    await expectLayoutOk(page);

    await row(page, "Football").click();
    await settled(page);
    const sheet = sheetOf(page);
    await expect(page).toHaveURL(/\?sheet=profile-position(:|%3A)football$/);
    const options = sheet.getByRole("group", { name: "Football: where do you like to play?" });
    await expect(options.getByRole("radio")).toHaveCount(5);
    await expect(options.getByRole("radio", { name: "No preference" })).toBeChecked();
    await expectLayoutOk(page, { within: SHEET });
    const results = await new AxeBuilder({ page }).include(SHEET).analyze();
    expect(results.violations).toEqual([]);

    await options.getByRole("radio", { name: "Goalkeeper" }).check();
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toHaveText("Position changed");
    await expect(sheet).toHaveCount(0);
    await expect(row(page, "Football")).toHaveText(/Goalkeeper$/);
    expect(server.writes.map((write) => write.body)).toEqual([
      {
        sports: ME.sports.map((sport) =>
          sport.sportId === "football" ? { ...sport, preferredPositionId: "gk" } : sport,
        ),
      },
    ]);

    // Back to no preference, with the keyboard.
    await row(page, "Football").press("Enter");
    await settled(page);
    const keeper = sheet.getByRole("radio", { name: "Goalkeeper" });
    await expect(keeper).toBeChecked();
    await keeper.focus();
    // Down to the last choice: Safari does not go round from the first one.
    for (const name of ["Defender", "Midfielder", "Forward", "No preference"]) {
      await page.keyboard.press("ArrowDown");
      await expect(sheet.getByRole("radio", { name })).toBeChecked();
    }
    await page.keyboard.press("Enter");
    await expect(sheet).toHaveCount(0);
    await expect(row(page, "Football")).toHaveText(/No preference$/);
  });

  test("keeps the sheet open when it cannot be saved", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL);
    await page.goto("/profile");
    await profileLoaded(page);
    server.failWrites = true;
    await row(page, "Padel").click();
    await settled(page);
    await sheetOf(page).getByRole("radio", { name: "Left side" }).check();
    await sheetOf(page).getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toHaveText("Your position could not be saved. Try again.");
    await expect(sheetOf(page)).toHaveAttribute("data-state", "open");
  });

  test("stays after the level survey and after adding a sport", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL, { surveys: { football: NEW_SHAPE_FOOTBALL } });
    await page.goto("/profile");
    await profileLoaded(page);
    await choose(page, "Football", "Forward");

    // The survey's "In goal" does not replace a position chosen by hand.
    await takeFootballSurvey(page, ["In goal", "I go in goal only", "More than 5 years"]);
    await expect(row(page, "Football")).toHaveText(/Forward$/);

    await page.getByRole("region", { name: "Level" }).getByRole("button", { name: "Add a sport" }).click();
    await page
      .locator('dialog[data-sheet="profile-sport"]')
      .getByRole("button", { name: "Volleyball" })
      .click();
    await settled(page, 'dialog[data-sheet="level"]');
    await page.keyboard.press("Escape");
    await expect(row(page, "Volleyball")).toHaveText(/No preference$/);
    await expect(row(page, "Football")).toHaveText(/Forward$/);
    expect(server.me.sports.find((sport) => sport.sportId === "football")?.preferredPositionId).toBe("fwd");
  });

  test("shows the position a survey answer set, and adding a sport keeps it", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL, { surveys: { football: NEW_SHAPE_FOOTBALL } });
    await page.goto("/profile");
    await profileLoaded(page);
    await takeFootballSurvey(page, ["In goal", "I go in goal only", "More than 5 years"]);
    await expect(row(page, "Football")).toHaveText(/Goalkeeper$/);

    await page.getByRole("region", { name: "Level" }).getByRole("button", { name: "Add a sport" }).click();
    await page
      .locator('dialog[data-sheet="profile-sport"]')
      .getByRole("button", { name: "Volleyball" })
      .click();
    await settled(page, 'dialog[data-sheet="level"]');
    expect(server.me.sports.find((sport) => sport.sportId === "football")?.preferredPositionId).toBe("gk");
    // Still the survey's to change: adding a sport did not turn it into a choice by hand.
    expect(server.positionsByHand).toEqual([]);
  });
});
