import AxeBuilder from "@axe-core/playwright";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

// The team dashboard (COURTAL-258): courtal.ro/team. The mock server answers with the contract's example.
const ACTIVITY = "/api/v1/management/activity";

test("the team sees who uses Courtal now, today and on each day", async ({ page }) => {
  await page.goto("/en/team");
  await expect(page).toHaveTitle("Team dashboard | Courtal");
  await expect(page.getByRole("heading", { level: 1, name: "People using Courtal" })).toBeVisible();

  const tiles = page.getByRole("region", { name: "Numbers" });
  await expect(tiles).toContainText("Active now3");
  await expect(tiles).toContainText("Today so far14");
  await expect(tiles).toContainText("New sign-ups today2");
  await expect(tiles).toContainText("Last 7 days41");
  await expect(tiles).toContainText("Last 30 days86");

  await expect(page.getByRole("img", { name: /^3 days\. The highest is 14/ })).toBeVisible();
  const rows = page.getByRole("table").getByRole("row");
  // The header, today, and the two finished days, newest first.
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(1)).toContainText("so far");
  await expect(rows.nth(1)).toContainText("14");
  await expect(rows.nth(2)).toContainText("12");

  await expectLayoutOk(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("refreshing asks again, and the numbers change", async ({ page }) => {
  let calls = 0;
  await page.route(
    (url) => url.pathname === ACTIVITY,
    async (route) => {
      calls += 1;
      const response = await route.fetch();
      const body = await response.json();
      await route.fulfill({ json: { ...body, activeNow: calls === 1 ? 3 : 5 } });
    },
  );
  await page.goto("/en/team");
  const tiles = page.getByRole("region", { name: "Numbers" });
  await expect(tiles).toContainText("Active now3");

  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(tiles).toContainText("Active now5");
});

test("anyone outside the team gets a short note, and no numbers", async ({ page }) => {
  await page.route(
    (url) => url.pathname === ACTIVITY,
    (route) =>
      route.fulfill({
        status: 403,
        contentType: "application/problem+json",
        json: { type: "https://courtal.app/problems/forbidden", title: "Forbidden", status: 403 },
      }),
  );
  await page.goto("/en/team");
  await expect(page.getByText("This page is only for the Courtal team.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Numbers" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Go to Home" })).toBeVisible();
  await expectLayoutOk(page);
});

test("a failed load offers to try again", async ({ page }) => {
  let fail = true;
  await page.route(
    (url) => url.pathname === ACTIVITY,
    (route) => (fail ? route.fulfill({ status: 500, json: {} }) : route.fallback()),
  );
  await page.goto("/en/team");
  await expect(page.getByText("The numbers could not be loaded.")).toBeVisible();

  fail = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("region", { name: "Numbers" })).toContainText("Active now3");
});

test("in Romanian", async ({ page }) => {
  await page.goto("/ro/team");
  await expect(page).toHaveTitle("Panoul echipei | Courtal");
  await expect(page.getByRole("heading", { level: 1, name: "Cine folosește Courtal" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Cifre" })).toContainText("Activi acum3");
});

test.describe("signed out", () => {
  test.use({ signedIn: false });

  test("the dashboard needs an account and comes back after signing in", async ({ page }) => {
    await page.goto("/en/team");
    await expect(page).toHaveURL(/\/en\/welcome\?next=%2Fen%2Fteam$/);
  });
});
