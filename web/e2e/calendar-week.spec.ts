import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { booking, setUpCalendar, spotAt, tile } from "./calendar-fixtures";
import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

// The calendar's week (COURTAL-239): one court at a time, at computer sizes.
test.use({
  baseURL: `http://management.localhost:${process.env.E2E_PORT ?? 3100}`,
  locale: "ro-RO",
  viewport: { width: 1280, height: 850 },
  isMobile: false,
  hasTouch: false,
});

test.beforeEach(({}, testInfo) => {
  // With text at 200% a computer gets the narrow layout, which calendar-phone.spec.ts looks at.
  const projects = ["android-large", "desktop", "iphone-kit-size"];
  test.skip(!projects.includes(testInfo.project.name), "Runs at computer sizes, once per browser engine.");
});

const bar = (page: Page) => page.getByRole("radiogroup", { name: "Arată" });
// The bar comes before the side panel, which has its own "Teren".
const courts = (page: Page) => page.getByRole("radiogroup", { name: "Teren" }).first();

test("the week shows one court's seven days, with today marked", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.schedule.bookings.push(booking(1, "10:00", "11:00", "Elena S.", {}));
  calendar.schedule.bookings.at(-1)!.startsAt = "2026-12-14T08:00:00Z";
  calendar.schedule.bookings.at(-1)!.endsAt = "2026-12-14T09:00:00Z";
  await page.goto("/");
  await expect(tile(page, "Iarina")).toBeVisible();
  await bar(page).getByRole("radio", { name: "Săptămână" }).click();

  await expect(page).toHaveURL(/\/\?view=week$/);
  await expect(page.getByRole("heading", { level: 1, name: "14-20 dec" })).toBeVisible();
  const days = page.getByRole("region").getByRole("heading", { level: 2 });
  await expect(days).toHaveText(["Lun 14", "Mar 15", "Mie 16", "Joi 17", "Vin 18", "Sâm 19", "Dum 20"]);
  await expect(page.getByRole("heading", { level: 2, name: "joi, 17 decembrie" })).toHaveAttribute(
    "aria-current",
    "date",
  );
  await expect(courts(page).getByRole("radio", { name: "Teren 1" })).toBeChecked();
  await expect(tile(page, "Iarina, Plătit, 19:00-20:00, joi, 17 decembrie")).toBeVisible();
  await expect(tile(page, "Elena S., Plătit, 10:00-11:00, luni, 14 decembrie")).toBeVisible();
  // Only Teren 1 is in it.
  await expect(tile(page, "Ionescu D.")).toHaveCount(0);
  await expect(page.getByText("14:30", { exact: true })).toBeVisible();

  await expectLayoutOk(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("changing between the day and the week keeps the date and the court", async ({ page }) => {
  await setUpCalendar(page);
  await page.goto("/?date=2026-12-18&view=week");
  await expect(page.getByRole("heading", { level: 1, name: "14-20 dec" })).toBeVisible();
  await courts(page).getByRole("radio", { name: "Teren 2" }).click();
  await expect(page).toHaveURL(/\?date=2026-12-18&view=week&court=court-2$/);
  await expect(
    tile(page, "Ionescu D., 180 lei de încasat, rezervat de jucător, 19:00-20:30, joi, 17 decembrie"),
  ).toBeVisible();
  await expect(tile(page, "Blocat, Întreținere, 09:00-11:00, joi")).toBeVisible();

  await bar(page).getByRole("radio", { name: "Zi" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Vineri, 18 dec" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Teren 3" })).toBeVisible();
  await expect(page).toHaveURL(/\?date=2026-12-18&court=court-2$/);

  await bar(page).getByRole("radio", { name: "Săptămână" }).click();
  await expect(courts(page).getByRole("radio", { name: "Teren 2" })).toBeChecked();
  await page.reload();
  await expect(courts(page).getByRole("radio", { name: "Teren 2" })).toBeChecked();
  await expect(page.getByRole("heading", { level: 1, name: "14-20 dec" })).toBeVisible();
});

test("the arrows move a week, and Azi comes back to this one", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/?view=week");
  await expect(tile(page, "Iarina")).toBeVisible();
  await page.getByRole("button", { name: "Săptămâna următoare" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "21-27 dec" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "joi, 24 decembrie" })).not.toHaveAttribute(
    "aria-current",
  );
  await page.getByRole("button", { name: "Săptămâna următoare" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "28 dec-3 ian" })).toBeVisible();
  await page.getByRole("button", { name: "Azi" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "14-20 dec" })).toBeVisible();
  await expect(page).toHaveURL(/\/\?view=week$/);
  await page.getByRole("button", { name: "Săptămâna dinainte" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "7-13 dec" })).toBeVisible();
  // The heading changes at once; the week's bookings are asked for a moment later.
  await expect
    .poll(() => calendar.asked)
    .toEqual(expect.arrayContaining(["2026-12-14", "2026-12-21", "2026-12-28", "2026-12-07"]));
});

test("a booking is added from the week, in the same panel as in the day", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/?view=week");
  await expect(tile(page, "Iarina")).toBeVisible();

  // A day that has passed takes nothing new.
  const monday = await spotAt(page, 1, "15:15");
  await page.mouse.click(monday.x, monday.y);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const friday = await spotAt(page, 5, "15:15");
  await page.mouse.move(friday.x, friday.y);
  // The hour on the left, and the spot.
  await expect(page.getByRole("region").getByText("15:00", { exact: true })).toHaveCount(2);
  await page.mouse.click(friday.x, friday.y);
  const open = page.getByRole("dialog", { name: "Vineri, 15:00" });
  await expect(open.getByRole("radio", { name: "Teren 1" })).toBeChecked();
  await expect(open.getByRole("combobox", { name: "Data" })).toHaveValue("2026-12-18");
  await page.keyboard.type("Maria P.");
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(tile(page, "Maria P., 120 lei de încasat, 15:00-16:00, vineri, 18 decembrie")).toBeVisible();
  expect(calendar.changes.at(-1)?.body).toMatchObject({
    courtId: "court-1",
    startsAt: "2026-12-18T13:00:00Z",
  });
});

test("the week follows the court and the date chosen in the panel", async ({ page }) => {
  await setUpCalendar(page);
  await page.goto("/?view=week");
  await tile(page, "Iarina").click();
  await page.getByRole("dialog", { name: "Iarina" }).getByRole("button", { name: "Modifică" }).click();
  const open = page.getByRole("dialog", { name: "Modifică" });
  await open.getByRole("radio", { name: "Teren 2" }).click();
  await expect(page.getByRole("region")).toHaveAccessibleName("Teren 2, 14-20 dec");
  // Teren 2 has Ionescu D. at 19:00.
  await expect(open.getByRole("combobox", { name: "Ora" })).toHaveAccessibleDescription(
    "Teren 2 e ocupat atunci.",
  );
  await open.getByRole("combobox", { name: "Data" }).selectOption("2026-12-22");
  await expect(page.getByRole("heading", { level: 1, name: "21-27 dec" })).toBeVisible();
  await expect(page.getByRole("region").getByText("19:00-20:00")).toBeVisible();
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(tile(page, "Iarina, Plătit, 19:00-20:00, marți, 22 decembrie")).toBeVisible();
});

test("many courts go in a list, and the week still fits", async ({ page }) => {
  await setUpCalendar(page, 6);
  await page.goto("/?view=week");
  const list = page.getByRole("combobox", { name: "Teren" });
  await expect(list).toHaveValue("court-1");
  await list.selectOption("court-6");
  await expect(page).toHaveURL(/court=court-6/);
  await expect(page.getByRole("region")).toHaveAccessibleName("Teren 6, 14-20 dec");
  await expectLayoutOk(page);
});

test("a booking found by the search opens in its court's week, with its card", async ({ page }) => {
  await setUpCalendar(page);
  await page.goto("/?view=week");
  await expect(tile(page, "Iarina")).toBeVisible();
  await page.getByRole("combobox", { name: "Caută o rezervare după nume sau telefon" }).fill("ionescu");
  await page.getByRole("listbox", { name: "Rezervări găsite" }).getByRole("option").first().click();
  await expect(page).toHaveURL(/\?view=week&court=court-2$/);
  await expect(courts(page).getByRole("radio", { name: "Teren 2" })).toBeChecked();
  await expect(page.getByRole("dialog", { name: "Ionescu D.", exact: true })).toContainText("19:00-20:30");
});
