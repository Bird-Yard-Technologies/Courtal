import { expect, test } from "@playwright/test";

import { another, CALENDAR, go, opened, PASSWORD } from "./people";

test("a player books a court in the app, and the club sees it in its calendar", async ({ page, browser }) => {
  // The club's manager signs in and lets players book in the app.
  await go(page, `${CALENDAR}/welcome?next=%2Fsettings%2Fplayers`);
  await page.getByRole("button", { name: "Intră în cont", exact: true }).click();
  const form = await opened(page, "signin");
  await form.getByRole("textbox", { name: "Email" }).fill("radu@courtal.test");
  await form.getByRole("textbox", { name: "Parolă" }).fill(PASSWORD);
  await form.getByRole("button", { name: "Intră în cont", exact: true }).click();
  const inApp = page.getByRole("switch", { name: "Rezervări în aplicația Courtal" });
  await expect(inApp).toBeVisible();
  if (!(await inApp.isChecked())) await inApp.click();
  await expect(inApp).toBeChecked();

  const player = await another(browser, "tom@courtal.test");
  await go(player, "/courts?sheet=venue:enjoy");
  await (await opened(player, "venue")).getByRole("button", { name: "Book a court" }).click();
  const court = await opened(player, "court");
  // In three days, the last time that is still free.
  await court
    .getByRole("button", { name: /^\w+day \d+ \w+$/ })
    .nth(3)
    .click();
  const free = court.locator("button:enabled").filter({ hasText: /^\d\d:\d\d/ });
  await expect(free.first()).toBeVisible();
  await free.last().click();
  const made = player.waitForResponse(
    (r) => r.url().endsWith("/api/v1/me/court-bookings") && r.request().method() === "POST",
  );
  await court.getByRole("button", { name: /^Book for/ }).click();
  const answer = await made;
  expect(answer.status()).toBe(201);
  const booking = (await answer.json()) as { startsAt: string; courtName: string };
  await expect(await opened(player, "booking")).toContainText(booking.courtName);

  const when = new Date(booking.startsAt);
  const day = when.toLocaleDateString("en-CA", { timeZone: "Europe/Bucharest" });
  const time = when.toLocaleTimeString("en-GB", { timeZone: "Europe/Bucharest", timeStyle: "short" });
  await go(page, `${CALENDAR}/?date=${day}`);
  await expect(
    page.getByRole("region").getByRole("button", { name: new RegExp(`Tom.*${time}.*${booking.courtName}`) }),
  ).toBeVisible();
});
