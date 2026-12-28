import { expect, test } from "@playwright/test";

import { another, go, linkInEmail, opened, PASSWORD, sheet, signIn } from "./people";

const now = Date.now().toString(36);

test("a new player signs up, gets to Home and confirms the email", async ({ page }) => {
  const email = `new.${now}@courtal.test`;
  await go(page, "/welcome");
  await page.getByRole("button", { name: "Get started", exact: true }).click();
  const form = await opened(page, "signup");
  await form.getByRole("textbox", { name: "First name" }).fill("Ana");
  await form.getByRole("textbox", { name: "Email" }).fill(email);
  await form.getByRole("textbox", { name: "Password" }).fill(PASSWORD);
  await form.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Your place" })).toBeVisible();

  await go(page, await linkInEmail(email, "confirm-email"));
  await expect(page.getByText("Your email is confirmed.", { exact: false }).first()).toBeVisible();
});

test("an organiser makes a game, a friend joins with the link, and the organiser sees them", async ({
  page,
  browser,
}) => {
  await signIn(page, "maria@courtal.test");
  await page.getByRole("button", { name: "Organise a game" }).click();
  const form = await opened(page, "organise");
  await form.getByRole("group", { name: "Sport" }).getByRole("button", { name: "Football" }).click();
  await form
    .getByRole("radiogroup", { name: "Format" })
    .getByRole("radio", { name: "6v6", exact: true })
    .click();
  await form.getByRole("combobox", { name: "Venue" }).fill("Făg");
  await form.getByRole("option").filter({ hasText: "Făget Sport Arena" }).first().click();
  await form.getByRole("group", { name: "Day" }).getByRole("button").nth(4).click();
  await form.getByRole("button", { name: "19:00" }).click();
  const made = page.waitForResponse(
    (r) => r.url().endsWith("/api/v1/games") && r.request().method() === "POST",
  );
  await form.getByRole("button", { name: "Create game" }).click();
  const answer = await made;
  expect(answer.status()).toBe(201);
  const game = (await answer.json()) as { id: string };
  // The Share sheet opens by itself, with the invite link.
  const invite = await (
    await opened(page, "share")
  )
    .getByRole("link", { name: "See what players get" })
    .getAttribute("href");

  const friend = await another(browser, "tom@courtal.test");
  await go(friend, invite!);
  await expect(friend.getByText("Maria invited you")).toBeVisible();
  // The radio itself is under its label.
  await friend
    .getByRole("group", { name: "Pick your spot" })
    .getByRole("radio", { name: /^Defender/ })
    .check({ force: true });
  await friend.getByRole("button", { name: "Join game" }).click();
  await expect(friend.getByRole("heading", { level: 2, name: "You're in." })).toBeVisible();
  await friend.context().close();

  await go(page, `/games?view=list&sheet=game:${game.id}`);
  const mine = await opened(page, "game");
  await expect(mine).toContainText("Tom");

  // The time still changes, and Tom stays (COURTAL-342).
  await mine.getByRole("button", { name: "Edit game" }).click();
  const change = await opened(page, "edit");
  await expect(change.getByRole("img", { name: "Tom", exact: true })).toBeVisible();
  await change.getByRole("button", { name: "20:00" }).click();
  await change.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet(page, "edit")).toHaveCount(0);
  await expect(mine).toContainText("20:00");
  await expect(mine).toContainText("Tom");
});

test("a player looks for a match", async ({ page }) => {
  await signIn(page, "tom@courtal.test");
  await page.getByRole("button", { name: "Find a match" }).click();
  const form = await opened(page, "find");
  await expect(form.locator("[aria-busy]")).toHaveCount(0);
  await form.getByRole("button", { name: "Every day" }).click();
  await form.getByRole("button", { name: /^Anytime/ }).click();
  const sent = page.waitForResponse(
    (r) => r.url().endsWith("/api/v1/me/match-requests") && r.request().method() === "POST",
  );
  await form.getByRole("button", { name: "Send request" }).click();
  expect((await sent).status()).toBe(201);
  await expect(sheet(page, "find")).toHaveCount(0);
});
