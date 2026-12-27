import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { booking, setUpCalendar, spotAt, tile, TODAY } from "./calendar-fixtures";
import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

// The venue calendar's day (COURTAL-237), at computer sizes like the rest of it (management.spec.ts).
test.use({
  baseURL: `http://management.localhost:${process.env.E2E_PORT ?? 3100}`,
  locale: "ro-RO",
  viewport: { width: 1280, height: 850 },
  isMobile: false,
  hasTouch: false,
});

test.beforeEach(({}, testInfo) => {
  const projects = ["android-large", "desktop", "iphone-kit-size", "text-zoom-200"];
  test.skip(!projects.includes(testInfo.project.name), "Runs at computer sizes, once per browser engine.");
});

const card = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });
const question = (page: Page) => page.getByRole("alertdialog");

test("the day shows every court, who has booked and who has paid", async ({ page }) => {
  await setUpCalendar(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Joi, 17 dec" })).toBeVisible();
  for (const name of ["Teren 1", "Teren 2", "Teren 3"]) {
    await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  }
  await expect(tile(page, "Iarina, Plătit, 19:00-20:00, Teren 1")).toBeVisible();
  await expect(tile(page, "Ionescu D., 180 lei de încasat, 19:00-20:30, Teren 2")).toBeVisible();
  await expect(tile(page, "Blocat, Întreținere, 09:00-11:00, Teren 2")).toBeVisible();
  await expect(page.getByText("14:30", { exact: true })).toBeVisible();

  await expectLayoutOk(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("an empty spot lights up under the mouse, and a click opens the panel for it", async ({ page }) => {
  await setUpCalendar(page);
  await page.goto("/");
  await expect(tile(page, "Iarina")).toBeVisible();
  const spot = await spotAt(page, 1, "15:15");
  await page.mouse.move(spot.x, spot.y);
  await expect(page.getByText("15:00", { exact: true })).toHaveCount(2);
  await page.mouse.click(spot.x, spot.y);
  await expect(page.getByRole("dialog", { name: "Joi, 15:00" })).toBeVisible();
  await page.keyboard.press("Escape");

  // Nothing can be added to a day that has passed.
  await page.getByRole("button", { name: "Ziua dinainte" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Miercuri, 16 dec" })).toBeVisible();
  await expect(page.getByRole("region")).not.toHaveAttribute("aria-busy");
  const past = await spotAt(page, 1, "15:15");
  await page.mouse.click(past.x, past.y);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a booking is marked as paid from its card", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  await tile(page, "Ionescu D.").click();
  const open = card(page, "Ionescu D.");
  await expect(open.getByText("180 lei")).toBeVisible();
  await expect(open.getByText("0700 000 124")).toBeVisible();
  await expect(open.getByText("19:00-20:30", { exact: true })).toBeVisible();
  await expectLayoutOk(page, { within: '[role="dialog"]' });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await open.getByRole("button", { name: "Am încasat" }).click();
  await expect(open.getByText("Plătit")).toBeVisible();
  await expect(open.getByRole("button", { name: "Am încasat" })).toHaveCount(0);
  await expect(tile(page, "Ionescu D., Plătit")).toBeVisible();
  expect(calendar.changes).toEqual([{ call: "PATCH b-2-19:00", body: { version: 1, paid: true } }]);
});

test("cancelling asks first, and says when the player gets a message", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");

  // Added by hand: nobody gets a message.
  await tile(page, "Iarina").click();
  await card(page, "Iarina").getByRole("button", { name: "Anulează" }).click();
  await expect(question(page)).toContainText(
    "Iarina, joi, 17 decembrie, 19:00-20:00, Teren 1. Terenul devine liber.",
  );
  await expect(question(page)).not.toContainText("mesaj");
  await question(page).getByRole("button", { name: "Păstreaz-o" }).click();
  await expect(question(page)).toHaveCount(0);
  await expect(card(page, "Iarina")).toBeVisible();
  expect(calendar.changes).toEqual([]);

  // Booked through WhatsApp.
  await tile(page, "Ionescu D.").focus();
  await page.keyboard.press("Enter");
  await card(page, "Ionescu D.").getByRole("button", { name: "Anulează" }).click();
  await expect(question(page)).toContainText("jucătorul primește un mesaj pe WhatsApp");
  // Colours are only right once it has faded in.
  await question(page).evaluate((dialog) =>
    Promise.all(dialog.getAnimations({ subtree: true }).map((animation) => animation.finished)),
  );
  expect((await new AxeBuilder({ page }).include('[role="alertdialog"]').analyze()).violations).toEqual([]);
  await question(page).getByRole("button", { name: "Anulează" }).click();
  await expect(tile(page, "Ionescu D.")).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("status").getByText("Rezervarea a fost anulată")).toBeVisible();
  expect(calendar.changes).toEqual([{ call: "POST b-2-19:00 cancel", body: { version: 1 } }]);
});

test("paying and cancelling work with the keyboard only", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  const booked = tile(page, "Ionescu D.");
  await booked.focus();
  await page.keyboard.press("Enter");
  const open = card(page, "Ionescu D.");
  await expect(open).toBeFocused();
  const press = async (name: string) => {
    // As many Tabs as it takes, and the focus has to stay inside what is open.
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press("Tab");
      const focused = await page.evaluate(() => document.activeElement?.textContent);
      if (focused === name) break;
    }
    await expect(page.locator(":focus")).toHaveText(name);
    await page.keyboard.press("Enter");
  };
  await press("Am încasat");
  await expect(open.getByText("Plătit")).toBeVisible();
  await expect(open).toBeFocused();

  // Escape answers the question with "keep it", and only the next one closes the card.
  await press("Anulează");
  await expect(question(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(question(page)).toHaveCount(0);
  await expect(open).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(open).toHaveCount(0);
  await expect(booked).toBeFocused();

  await page.keyboard.press("Enter");
  await press("Anulează");
  await press("Anulează");
  await expect(booked).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  expect(calendar.changes.map(({ call }) => call)).toEqual(["PATCH b-2-19:00", "POST b-2-19:00 cancel"]);
  expect(calendar.changes[1].body).toEqual({ version: 2 });
});

test("a blocked time is opened again from the same card", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  await tile(page, "Blocat, Întreținere").click();
  const open = card(page, "Blocat, Întreținere");
  await expect(open.getByText("09:00-11:00", { exact: true })).toBeVisible();
  await expect(open.getByRole("button", { name: "Modifică" })).toBeVisible();
  await open.getByRole("button", { name: "Deblochează" }).click();
  await expect(tile(page, "Blocat")).toHaveCount(0);
  await expect(page.getByRole("status").getByText("Terenul e din nou liber")).toBeVisible();
  expect(calendar.changes).toEqual([{ call: "DELETE block-1", body: null }]);
});

test("a booking someone else changed is not overwritten, and the new version shows", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  await tile(page, "Ionescu D.").click();
  const open = card(page, "Ionescu D.");

  calendar.refuse = 500;
  await open.getByRole("button", { name: "Am încasat" }).click();
  await expect(open.getByRole("alert")).toHaveText("Nu a mers. Încearcă din nou.");

  calendar.refuse = 409;
  calendar.schedule.bookings = calendar.schedule.bookings.map((one) =>
    one.customerName === "Ionescu D." ? { ...one, paid: true, version: 2 } : one,
  );
  await open.getByRole("button", { name: "Am încasat" }).click();
  await expect(open.getByRole("alert")).toContainText("Altcineva a schimbat-o între timp.");
  await expect(open.getByText("Plătit")).toBeVisible();
});

test("a WhatsApp booking appears by itself within 30 seconds", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  await expect(tile(page, "Iarina")).toBeVisible();
  calendar.schedule.bookings.push(
    booking(1, "15:00", "16:00", "Vlad M.", { source: "whatsapp", paid: false }),
  );
  await page.clock.runFor(30_000);
  await expect(tile(page, "Vlad M., 120 lei de încasat")).toBeVisible();

  // When the calendar cannot ask, what there is stays, and it says so.
  calendar.down = true;
  await page.clock.runFor(30_000);
  await expect(page.getByRole("alert").getByText("Calendarul nu a putut fi actualizat.")).toBeVisible();
  await expect(tile(page, "Vlad M.")).toBeVisible();
  await expectLayoutOk(page);
  calendar.down = false;
  await page.getByRole("button", { name: "Încearcă din nou" }).click();
  await expect(page.getByText("Calendarul nu a putut fi actualizat.")).toHaveCount(0);
});

test("a day that loads or failed to load never looks free (COURTAL-327)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  await expect(tile(page, "Iarina")).toBeVisible();

  let arrive = () => {};
  calendar.hold = new Promise((resolve) => (arrive = resolve));
  await page.getByRole("button", { name: "Ziua următoare" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Vineri, 18 dec" })).toBeVisible();
  await expect(page.getByRole("status").getByText("Se încarcă rezervările")).toBeVisible();
  await expect(page.locator("[data-spots]")).toHaveCount(0);
  const spot = await spotAt(page, 1, "15:15");
  await page.mouse.click(spot.x, spot.y);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // It fails: no grid at all, until it works again.
  calendar.down = true;
  arrive();
  await expect(page.getByRole("alert").getByText("Rezervările nu au putut fi încărcate.")).toBeVisible();
  await expect(page.getByRole("region")).toHaveCount(0);
  await expectLayoutOk(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  calendar.down = false;
  await page.getByRole("button", { name: "Încearcă din nou" }).click();
  await expect(page.locator("[data-spots]")).toHaveCount(3);
  await expect(page.getByText("Se încarcă rezervările")).toHaveCount(0);
});

test("the arrows change the day, the address keeps it, and Azi comes back", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  await expect(tile(page, "Iarina")).toBeVisible();
  await page.getByRole("button", { name: "Ziua următoare" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Vineri, 18 dec" })).toBeVisible();
  await expect(page).toHaveURL(/\/\?date=2026-12-18$/);
  await expect(tile(page, "Iarina")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Vineri, 18 dec" })).toBeVisible();
  await page.getByRole("button", { name: "Azi" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(tile(page, "Iarina")).toBeVisible();
  expect(new Set(calendar.asked)).toEqual(new Set([TODAY, "2026-12-18"]));
});

test("long names and many courts still fit", async ({ page }) => {
  const calendar = await setUpCalendar(page, 9);
  const long = "Asociația Clubul Sportiv Studențesc Universitatea Cluj";
  calendar.schedule.bookings = [
    booking(9, "19:00", "20:00", long, { paid: false }),
    booking(8, "19:00", "19:30", "Mihnea Constantinescu-Brâncoveanu"),
  ];
  await page.goto("/");
  const booked = tile(page, long);
  // The grid scrolls inside, the page does not, and the hours stay in sight.
  await booked.evaluate((el) => el.scrollIntoView({ block: "center", inline: "center" }));
  await expect(page.getByText("19:00", { exact: true })).toBeInViewport();
  await expect(booked.getByText("120 lei")).toBeInViewport();
  await expectLayoutOk(page);
  await booked.click();
  await expectLayoutOk(page, { within: '[role="dialog"]' });
});

test.describe("with a finger", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("the first tap opens a spot, and a phone number can be called", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "android-large", "One touch browser is enough.");
    await setUpCalendar(page);
    await page.goto("/");
    await expect(tile(page, "Iarina")).toBeVisible();
    const spot = await spotAt(page, 1, "15:15");
    await page.touchscreen.tap(spot.x, spot.y);
    await expect(page.getByRole("dialog", { name: "Joi, 15:00" })).toBeVisible();
    await page.keyboard.press("Escape");
    await tile(page, "Ionescu D.").tap();
    await expect(page.getByRole("link", { name: "0700 000 124" })).toHaveAttribute(
      "href",
      "tel:+40700000124",
    );
  });
});
