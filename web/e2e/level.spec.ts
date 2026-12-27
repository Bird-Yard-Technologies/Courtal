import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import { levelOf, NEW_SHAPE_FOOTBALL } from "./level-fixtures";
import { ME, setUpProfile } from "./profile-fixtures";

/*
 * The level survey and its result (COURTAL-128, decision D24), opened from Profile's Level card. The
 * questions, scoring and bands are the team's own, from docs/level-survey.json (level-fixtures.ts).
 */

const SHEET = 'dialog[data-sheet="level"]';
const sheetOf = (page: Page) => page.locator(SHEET);
const toast = (page: Page) => page.getByRole("status");
const levelCard = (page: Page) => page.getByRole("region", { name: /^(Level|Nivel)$/ });
const row = (page: Page, sport: string) =>
  levelCard(page).getByRole("button", { name: new RegExp(`^${sport}`) });

/** Waits for the sheet's opening animation to end, as the centred dialog on desktop grows from 96%. */
async function settled(page: Page) {
  await page.waitForFunction(
    (selector) =>
      document
        .querySelector(selector)
        ?.getAnimations({ subtree: true })
        .every((animation) => animation.playState === "finished") ?? false,
    SHEET,
  );
}

async function openProfile(page: Page, title = "Profile") {
  await page.goto("/profile");
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeAttached();
  await expect(levelCard(page).getByRole("button").first()).toBeVisible();
  await expect(page.locator("main ul").first()).not.toHaveAttribute("aria-busy");
}

async function openSurvey(page: Page, sport = "Football") {
  await row(page, sport).click();
  await expect(sheetOf(page)).toHaveAttribute("data-state", "open");
  await settled(page);
}

/** Answers every question from where the sheet is, with the answer at `pick`, up to the last Next. */
async function answerAll(sheet: Locator, pick: number, total = 8) {
  for (let n = 1; n <= total; n += 1) {
    await expect(sheet.getByRole("progressbar")).toHaveAccessibleName(`Question ${n} of ${total}`);
    const answers = sheet.getByRole("radio");
    await answers.nth(Math.min(pick, (await answers.count()) - 1)).check();
    if (n < total) await sheet.getByRole("button", { name: "Next" }).click();
  }
}

/** A profile whose tennis survey is taken, with the level it gave and what it was moved by. */
function surveyed(surveyLevel: number, adjustment = 0) {
  const level = levelOf("tennis", surveyLevel, adjustment);
  return {
    me: {
      ...ME,
      sports: ME.sports.map((sport) =>
        sport.sportId === "tennis" ? { ...sport, level: level.level } : sport,
      ),
    },
    levels: [level],
  };
}

test.describe("Level survey", () => {
  test("takes a sport's survey, one question per screen, and shows the level in Profile", async ({
    page,
    baseURL,
  }) => {
    const server = await setUpProfile(page, baseURL);
    await openProfile(page);
    await expect(row(page, "Football")).toHaveText(/^FootballUnleveled1 game playedSet your level$/);

    await openSurvey(page);
    const sheet = sheetOf(page);
    await expect(page).toHaveURL(/\?sheet=level(:|%3A)football$/);
    await expect(sheet.getByRole("heading", { name: "Your football level" })).toBeVisible();
    await expect(sheet).toContainText("Answer a few short questions to get your starting level.");
    await expectLayoutOk(page, { within: SHEET });

    await sheet.getByRole("button", { name: "Start" }).click();
    await expect(
      sheet.getByRole("group", { name: "Where would you place yourself in football?" }),
    ).toBeVisible();
    await expect(sheet.getByText("Question 1 of 8")).toBeVisible();
    await expect(sheet.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
    await expect(sheet.getByRole("radio")).toHaveCount(5);
    // Nothing is chosen for you, and Next waits for an answer.
    await expect(sheet.getByRole("radio", { checked: true })).toHaveCount(0);
    await expect(sheet.getByRole("button", { name: "Next" })).toBeDisabled();
    await expectLayoutOk(page, { within: SHEET });
    expect((await new AxeBuilder({ page }).include(SHEET).analyze()).violations).toEqual([]);

    await answerAll(sheet, 2);
    await expect(sheet.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "8");
    await sheet.getByRole("button", { name: "See your level" }).click();

    // The level, its band and the band's description.
    await expect(sheet.getByText("Your level: 3.4", { exact: true })).toBeVisible();
    await expect(sheet.getByText("Intermediate", { exact: true })).toBeVisible();
    await expect(sheet).toContainText("You control most situations at a steady pace");
    await expect(sheet.getByRole("slider", { name: "Not quite right? Move it by up to 0.5." })).toHaveValue(
      "0",
    );
    await expectLayoutOk(page, { within: SHEET });
    expect((await new AxeBuilder({ page }).include(SHEET).analyze()).violations).toEqual([]);

    expect(server.writes).toHaveLength(1);
    expect(server.writes[0]).toMatchObject({ method: "POST", path: "/api/v1/me/levels/football/survey" });
    expect((server.writes[0].body as { answers: unknown[] }).answers).toEqual([
      { questionId: "placement", answerId: "intermediate" },
      { questionId: "ball", answerId: "3" },
      { questionId: "reading", answerId: "3" },
      { questionId: "fitness", answerId: "3" },
      { questionId: "years", answerId: "1to3" },
      expect.objectContaining({ questionId: "coaching" }),
      expect.objectContaining({ questionId: "frequency" }),
      expect.objectContaining({ questionId: "competition" }),
    ]);

    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(row(page, "Football")).toHaveText(/^Football3\.4 Intermediate1 game played/);
    // Seven bars for the scale on every row; a sport without a survey stays unleveled.
    await expect(row(page, "Football").locator("span[aria-hidden] > span")).toHaveCount(7);
    await expect(row(page, "Tennis").locator("span[aria-hidden] > span")).toHaveCount(7);
    await expect(row(page, "Tennis")).toHaveText(/^TennisUnleveled3 games played/);
    await expectLayoutOk(page);
  });

  test("goes back a question and keeps what you answered", async ({ page, baseURL }) => {
    await setUpProfile(page, baseURL);
    await openProfile(page);
    await openSurvey(page);
    const sheet = sheetOf(page);
    await sheet.getByRole("button", { name: "Start" }).click();

    await sheet.getByRole("radio", { name: "Advanced" }).check();
    await sheet.getByRole("button", { name: "Next" }).click();
    await expect(sheet.getByText("Question 2 of 8")).toBeVisible();
    await expect(sheet.getByRole("radio", { checked: true })).toHaveCount(0);

    await sheet.getByRole("button", { name: "Back" }).click();
    await expect(sheet.getByText("Question 1 of 8")).toBeVisible();
    await expect(sheet.getByRole("radio", { name: "Advanced" })).toBeChecked();
    // Back from the first question is the start.
    await sheet.getByRole("button", { name: "Back" }).click();
    await expect(sheet.getByRole("button", { name: "Start" })).toBeVisible();
  });

  test("opens at your level for a survey you took, and the slider moves it by up to 0.5", async ({
    page,
    baseURL,
  }) => {
    const server = await setUpProfile(page, baseURL, surveyed(3.8));
    await openProfile(page);
    await expect(row(page, "Tennis")).toHaveText(/^Tennis3\.8 Intermediate3 games played/);

    await openSurvey(page, "Tennis");
    const sheet = sheetOf(page);
    await expect(sheet.getByText("Your level: 3.8", { exact: true })).toBeVisible();
    const slider = sheet.getByRole("slider");
    await expect(slider).toHaveAttribute("min", "-5");
    await expect(slider).toHaveAttribute("max", "5");
    // The ends say how far it goes.
    await expect(sheet.getByText("3.3", { exact: true })).toBeVisible();
    await expect(sheet.getByText("4.3", { exact: true })).toBeVisible();

    await slider.focus();
    for (let i = 0; i < 3; i += 1) await page.keyboard.press("ArrowRight");
    // The number follows at once; the band follows once the level is saved.
    await expect(sheet.getByText("Your level: 4.1", { exact: true })).toBeVisible();
    await expect(slider).toHaveAttribute("aria-valuetext", "4.1");
    await expect(sheet.getByText("Advanced", { exact: true })).toBeVisible();
    // One save for the three steps.
    expect(server.writes).toEqual([
      { method: "PATCH", path: "/api/v1/me/levels/tennis", body: { adjustment: 0.3 } },
    ]);

    // It stops half a level away.
    for (let i = 0; i < 6; i += 1) await page.keyboard.press("ArrowRight");
    await expect(sheet.getByText("Your level: 4.3", { exact: true })).toBeVisible();
    await expect(slider).toHaveValue("5");

    // Done sends what is still waiting.
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(row(page, "Tennis")).toHaveText(/^Tennis4\.3 Advanced/);
    expect(server.writes.at(-1)).toEqual({
      method: "PATCH",
      path: "/api/v1/me/levels/tennis",
      body: { adjustment: 0.5 },
    });
  });

  test("the slider stops where the scale ends", async ({ page, baseURL }) => {
    await setUpProfile(page, baseURL, surveyed(0.3));
    await openProfile(page);
    await openSurvey(page, "Tennis");
    const slider = sheetOf(page).getByRole("slider");
    await expect(slider).toHaveAttribute("min", "-3");
    await expect(slider).toHaveAttribute("max", "5");
    await expect(sheetOf(page).getByText("0.0", { exact: true })).toBeVisible();
    await expect(sheetOf(page).getByText("New to the sport", { exact: true })).toBeVisible();
  });

  test("takes the survey again, which starts from the new result", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL, surveyed(3.8, 0.4));
    await openProfile(page);
    await openSurvey(page, "Tennis");
    const sheet = sheetOf(page);
    await expect(sheet.getByText("Your level: 4.2", { exact: true })).toBeVisible();
    await expect(sheet.getByRole("slider")).toHaveValue("4");

    await sheet.getByRole("button", { name: "Take the survey again" }).click();
    await expect(
      sheet.getByRole("group", { name: "Where would you place yourself in tennis?" }),
    ).toBeVisible();
    await answerAll(sheet, 3);
    await sheet.getByRole("button", { name: "See your level" }).click();
    await expect(sheet.getByText("Your level: 4.7", { exact: true })).toBeVisible();
    await expect(sheet.getByRole("slider")).toHaveValue("0");
    expect(server.writes.map((write) => `${write.method} ${write.path}`)).toEqual([
      "POST /api/v1/me/levels/tennis/survey",
    ]);
  });

  test("says so when the questions cannot be loaded, and tries again", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL);
    server.failSurvey = true;
    await openProfile(page);
    await openSurvey(page);
    const sheet = sheetOf(page);
    await expect(sheet.getByText("The questions could not be loaded.")).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Start" })).toHaveCount(0);

    server.failSurvey = false;
    await sheet.getByRole("button", { name: "Try again" }).click();
    await sheet.getByRole("button", { name: "Start" }).click();
    await expect(sheet.getByText("Question 1 of 8")).toBeVisible();
  });

  test("keeps your answers when they cannot be sent", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL);
    await openProfile(page);
    await openSurvey(page);
    const sheet = sheetOf(page);
    await sheet.getByRole("button", { name: "Start" }).click();
    await answerAll(sheet, 1);

    server.failWrites = true;
    await sheet.getByRole("button", { name: "See your level" }).click();
    await expect(toast(page)).toHaveText("Your answers could not be sent. Try again.");
    await expect(sheet.getByText("Question 8 of 8")).toBeVisible();
    await expect(sheet.getByRole("radio", { checked: true })).toHaveCount(1);

    server.failWrites = false;
    await sheet.getByRole("button", { name: "See your level" }).click();
    await expect(sheet.getByRole("slider")).toBeVisible();
  });

  test("puts the slider back when the level cannot be saved", async ({ page, baseURL }) => {
    const server = await setUpProfile(page, baseURL, surveyed(3.8));
    await openProfile(page);
    await openSurvey(page, "Tennis");
    const sheet = sheetOf(page);
    server.failWrites = true;
    await sheet.getByRole("slider").focus();
    await page.keyboard.press("ArrowLeft");
    await expect(sheet.getByText("Your level: 3.7", { exact: true })).toBeVisible();
    await expect(toast(page)).toHaveText("Your level could not be saved. Try again.");
    await expect(sheet.getByText("Your level: 3.8", { exact: true })).toBeVisible();
    await expect(sheet.getByRole("slider")).toHaveValue("0");
  });

  test("opens from its address, and starts again each time it opens", async ({ page, baseURL }) => {
    await setUpProfile(page, baseURL);
    await page.goto("/profile?sheet=level:padel");
    const sheet = sheetOf(page);
    await expect(sheet).toHaveAttribute("data-state", "open");
    await expect(sheet.getByRole("heading", { name: "Your padel level" })).toBeVisible();
    await sheet.getByRole("button", { name: "Start" }).click();
    await sheet.getByRole("radio").first().check();
    await sheet.getByRole("button", { name: "Next" }).click();
    await expect(sheet.getByText("Question 2 of 8")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await openSurvey(page, "Padel");
    await expect(sheet.getByRole("button", { name: "Start" })).toBeVisible();
  });

  test("the browser's Back goes one question back, and a refresh keeps the answers (COURTAL-319)", async ({
    page,
    baseURL,
  }) => {
    await setUpProfile(page, baseURL);
    await openProfile(page);
    await openSurvey(page);
    const sheet = sheetOf(page);
    await sheet.getByRole("button", { name: "Start" }).click();
    await sheet.getByRole("radio", { name: "Advanced" }).check();
    await sheet.getByRole("button", { name: "Next" }).click();
    await sheet.getByRole("radio").nth(1).check();
    await sheet.getByRole("button", { name: "Next" }).click();
    await expect(sheet.getByText("Question 3 of 8")).toBeVisible();

    await page.goBack();
    await expect(sheet.getByText("Question 2 of 8")).toBeVisible();
    await expect(sheet.getByRole("radio").nth(1)).toBeChecked();
    await page.reload();
    await expect(sheet.getByText("Question 2 of 8")).toBeVisible();
    await expect(sheet.getByRole("radio").nth(1)).toBeChecked();
    await page.goBack();
    await expect(sheet.getByRole("radio", { name: "Advanced" })).toBeChecked();
    await page.goBack();
    await expect(sheet.getByRole("button", { name: "Start" })).toBeVisible();

    // Closing in the middle closes the whole sheet, and the next Back does not open it again.
    await sheet.getByRole("button", { name: "Start" }).click();
    await sheet.getByRole("button", { name: "Next" }).click();
    await expect(sheet.getByText("Question 2 of 8")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(page).toHaveURL(/\/profile$/);

    // Signing out would forget them; opening it again does not.
    await openSurvey(page);
    await sheet.getByRole("button", { name: "Start" }).click();
    await expect(sheet.getByRole("radio", { name: "Advanced" })).toBeChecked();
  });

  test("works with the keyboard alone", async ({ page, baseURL, isMobile }) => {
    test.skip(isMobile, "Phones have no keyboard to move focus with.");
    await setUpProfile(page, baseURL);
    await openProfile(page);
    await row(page, "Football").focus();
    await page.keyboard.press("Enter");
    const sheet = sheetOf(page);
    await expect(sheet).toHaveAttribute("data-state", "open");
    await settled(page);

    await sheet.getByRole("button", { name: "Start" }).focus();
    await page.keyboard.press("Enter");
    // Focus is on the new question, so Tab starts at its answers.
    await expect(sheet.locator(":focus")).toContainText("Where would you place yourself in football?");
    await page.keyboard.press("Tab");
    await expect(sheet.getByRole("radio").first()).toBeFocused();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowDown");
    await expect(sheet.getByRole("radio").nth(1)).toBeChecked();
    await page.keyboard.press("Tab");
    await expect(sheet.getByRole("button", { name: "Back" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(sheet.getByRole("button", { name: "Next" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(sheet.getByText("Question 2 of 8")).toBeVisible();
    await expect(sheet.locator(":focus")).toContainText("Question 2 of 8");
  });

  test("shows a follow-up only after its answer, and drops it when you go back and change that answer", async ({
    page,
    baseURL,
  }) => {
    // COURTAL-181: a context question, a keeper follow-up in place of the ball question, a line above a
    // question and a second line under an answer.
    const server = await setUpProfile(page, baseURL, { surveys: { football: NEW_SHAPE_FOOTBALL } });
    await openProfile(page);
    await openSurvey(page);
    const sheet = sheetOf(page);
    await sheet.getByRole("button", { name: "Start" }).click();

    // Before an answer, the follow-ups are not counted.
    await expect(sheet.getByRole("progressbar")).toHaveAccessibleName("Question 1 of 2");
    await expect(sheet.getByRole("group", { name: /^Where do you usually play\?/ })).toBeVisible();
    await expect(sheet.getByText("This does not change your level.")).toBeVisible();
    await sheet.getByRole("radio", { name: "In goal" }).check();
    await expect(sheet.getByRole("progressbar")).toHaveAccessibleName("Question 1 of 3");
    await expectLayoutOk(page, { within: SHEET });
    expect((await new AxeBuilder({ page }).include(SHEET).analyze()).violations).toEqual([]);

    await sheet.getByRole("button", { name: "Next" }).click();
    await expect(sheet.getByRole("group", { name: "In goal..." })).toBeVisible();
    await expect(sheet.getByRole("progressbar")).toHaveAccessibleName("Question 2 of 3");
    await sheet.getByRole("radio", { name: "I have played in goal for a club" }).check();

    // Back to the first question: another answer hides the keeper question and shows the ball question.
    await sheet.getByRole("button", { name: "Back" }).click();
    await sheet.getByRole("radio", { name: "At the back" }).check();
    await sheet.getByRole("button", { name: "Next" }).click();
    await expect(sheet.getByRole("group", { name: "When the ball comes to you..." })).toBeVisible();
    await expect(sheet.getByText("Think of a normal game against players at your level.")).toBeVisible();
    await expect(sheet.getByText("And pass to a teammate most of the time.")).toBeVisible();
    await expect(sheet.getByRole("progressbar")).toHaveAccessibleName("Question 2 of 3");
    await expectLayoutOk(page, { within: SHEET });
    await sheet.getByRole("radio", { name: /^I control it with one touch/ }).check();
    await sheet.getByRole("button", { name: "Next" }).click();
    await sheet.getByRole("radio", { name: "More than 5 years" }).check();
    await sheet.getByRole("button", { name: "See your level" }).click();

    // (3.5 x 2 + 4.5) / 3: the position is not scored, and the keeper answer is not sent.
    await expect(sheet.getByText("Your level: 3.8", { exact: true })).toBeVisible();
    expect(server.writes[0].body).toEqual({
      version: 2,
      answers: [
        { questionId: "position", answerId: "def" },
        { questionId: "ball", answerId: "2" },
        { questionId: "years", answerId: "over5" },
      ],
    });
  });

  test("starts again with the new questions when the survey changed while you answered", async ({
    page,
    baseURL,
  }) => {
    const server = await setUpProfile(page, baseURL, {
      changeSurvey: { sportId: "football", to: NEW_SHAPE_FOOTBALL },
    });
    await openProfile(page);
    await openSurvey(page);
    const sheet = sheetOf(page);
    await sheet.getByRole("button", { name: "Start" }).click();
    await answerAll(sheet, 2);
    await sheet.getByRole("button", { name: "See your level" }).click();

    await expect(toast(page)).toContainText("The questions have changed. Start again with the new ones.");
    expect((server.writes[0].body as { version: number }).version).toBe(1);
    await sheet.getByRole("button", { name: "Start" }).click();
    await expect(sheet.getByRole("progressbar")).toHaveAccessibleName("Question 1 of 2");
    await expect(sheet.getByRole("radio", { checked: true })).toHaveCount(0);
  });

  test("offers the new survey for a level from an older one", async ({ page, baseURL }) => {
    const older = levelOf("tennis", 3.4, 0, "en", 1, 2);
    await setUpProfile(page, baseURL, {
      me: { ...ME, sports: ME.sports.map((s) => (s.sportId === "tennis" ? { ...s, level: 3.4 } : s)) },
      levels: [older],
    });
    await openProfile(page);
    await expect(row(page, "Tennis")).toHaveText(/^Tennis3\.4 IntermediateTake the new survey/);
    await openSurvey(page, "Tennis");
    const sheet = sheetOf(page);
    await expect(sheet.getByText("Your level: 3.4", { exact: true })).toBeVisible();
    await expect(sheet).toContainText("The tennis questions have changed since you answered them.");
    await expectLayoutOk(page, { within: SHEET });
    await sheet.getByRole("button", { name: "Take the new survey" }).click();
    await expect(sheet.getByRole("progressbar")).toBeVisible();
  });

  test.describe("in a Romanian browser", () => {
    test.use({ locale: "ro-RO" });

    test("is in Romanian, with the level written with a comma", async ({ page, baseURL }) => {
      await setUpProfile(page, baseURL, { language: "ro" });
      await openProfile(page, "Profil");
      await row(page, "Fotbal").click();
      const sheet = sheetOf(page);
      await expect(sheet.getByRole("heading", { name: "Nivelul tău la fotbal" })).toBeVisible();
      await sheet.getByRole("button", { name: "Începe" }).click();
      await expect(sheet.getByRole("group", { name: "Unde te-ai situa la fotbal?" })).toBeVisible();
      await expect(sheet.getByText("Întrebarea 1 din 8")).toBeVisible();
      for (let n = 1; n <= 8; n += 1) {
        await expect(sheet.getByRole("progressbar")).toHaveAccessibleName(`Întrebarea ${n} din 8`);
        await sheet.getByRole("radio").nth(2).check();
        await sheet.getByRole("button", { name: n < 8 ? "Continuă" : "Vezi nivelul tău" }).click();
      }
      await expect(sheet.getByText("Nivelul tău: 3,4", { exact: true })).toBeVisible();
      await expect(sheet.getByText("Intermediar", { exact: true })).toBeVisible();
      await expect(
        sheet.getByRole("slider", { name: "Nu e chiar așa? Mută-l cu cel mult 0,5." }),
      ).toBeVisible();
      await sheet.getByRole("button", { name: "Gata" }).click();
      await expect(row(page, "Fotbal")).toHaveText(/^Fotbal3,4 Intermediar/);
    });
  });
});
