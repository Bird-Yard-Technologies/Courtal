import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { booking, fadedIn, setUpCalendar, spotAt, tile } from "./calendar-fixtures";
import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

// The calendar's side panel (COURTAL-238): adding, changing and blocking, at computer sizes.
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

const panel = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });

/** Opens the panel from an empty spot, as a person does: one click. */
async function clickSpot(page: Page, court: number, time: string) {
  await expect(tile(page, "Iarina")).toBeVisible();
  const spot = await spotAt(page, court, time);
  await page.mouse.click(spot.x, spot.y);
}

test("a booking takes two clicks and the name", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  await clickSpot(page, 1, "15:15");
  const open = panel(page, "Joi, 15:00");
  await expect(open.getByRole("textbox", { name: "Nume" })).toBeFocused();
  await expect(open.getByRole("radio", { name: "Teren 1" })).toBeChecked();
  await expect(open.getByRole("combobox", { name: "Ora" })).toHaveValue(String(15 * 60));
  await expect(open.getByRole("radio", { name: "60 min" })).toBeChecked();
  await expect(open.getByText("Plata, 120 lei")).toBeVisible();
  // The calendar shows the time being chosen.
  await expect(page.getByRole("region").getByText("15:00-16:00")).toBeVisible();
  await expectLayoutOk(page, { within: '[role="dialog"]' });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.keyboard.type("Maria P.");
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(open).toHaveCount(0);
  await expect(tile(page, "Maria P., 120 lei de încasat, 15:00-16:00, Teren 1")).toBeVisible();
  await expect(page.getByRole("status").getByText("Rezervarea e în calendar")).toBeVisible();
  expect(calendar.changes).toEqual([
    {
      call: "POST",
      body: {
        customerName: "Maria P.",
        courtId: "court-1",
        startsAt: "2026-12-17T13:00:00Z",
        lengthMinutes: 60,
        paid: false,
      },
    },
  ]);
});

test("a booking needs a name, and a phone number that is one", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  await clickSpot(page, 1, "15:15");
  const open = panel(page, "Joi, 15:00");
  await open.getByRole("button", { name: "Salvează" }).click();
  const name = open.getByRole("textbox", { name: "Nume" });
  await expect(name).toBeFocused();
  await expect(name).toHaveAccessibleDescription("Scrie cine a rezervat.");
  expect(calendar.changes).toEqual([]);

  await name.fill("Maria P.");
  await expect(name).not.toHaveAttribute("aria-invalid");
  await open.getByRole("textbox", { name: "Telefon" }).fill("nu are");
  await open.getByText("Numerar", { exact: true }).click();
  await expect(open.getByRole("radio", { name: "Numerar" })).toBeChecked();
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(open.getByRole("textbox", { name: "Telefon" })).toHaveAccessibleDescription(
    "Nu pare un număr de telefon.",
  );
  await open.getByRole("textbox", { name: "Telefon" }).fill("0700 000 140");
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(tile(page, "Maria P., Plătit, 15:00-16:00")).toBeVisible();
  expect(calendar.changes.at(-1)?.body).toMatchObject({
    customerPhone: "0700 000 140",
    paid: true,
    paidWith: "cash",
  });
});

test("Rezervare opens the next free time, and the date moves the calendar", async ({ page }) => {
  await setUpCalendar(page);
  await page.goto("/");
  await expect(tile(page, "Iarina")).toBeVisible();
  // It is 14:30, and Teren 1 is free until 17:00.
  await page.getByRole("button", { name: "Rezervare" }).click();
  await expect(panel(page, "Joi, 14:30").getByRole("radio", { name: "Teren 1" })).toBeChecked();

  // The title follows what is chosen.
  const open = page.getByRole("dialog");
  await open.getByRole("combobox", { name: "Data" }).selectOption("2026-12-18");
  await expect(page.getByRole("heading", { level: 1, name: "Vineri, 18 dec" })).toBeVisible();
  await expect(open).toHaveAccessibleName("Vineri, 14:30");
  await expect(page.getByRole("region").getByText("14:30-15:30")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region").getByText("14:30-15:30")).toHaveCount(0);
});

test("a booking is moved to another court and made shorter", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  await tile(page, "Ionescu D.").click();
  await page.getByRole("dialog", { name: "Ionescu D." }).getByRole("button", { name: "Modifică" }).click();
  const open = panel(page, "Modifică");
  await expect(open.getByRole("textbox", { name: "Nume" })).toHaveValue("Ionescu D.");
  await expect(open.getByRole("textbox", { name: "Telefon" })).toHaveValue("0700 000 124");
  await expect(open.getByRole("radio", { name: "Teren 2" })).toBeChecked();
  await expect(open.getByRole("radio", { name: "90 min" })).toBeChecked();
  await expect(open.getByRole("radio", { name: "Neplătit" })).toBeChecked();
  await expect(open.getByText("Plata, 180 lei")).toBeVisible();
  await expectLayoutOk(page, { within: '[role="dialog"]' });

  // Vlad T. plays on Teren 3 from 20:00: that is known before saving.
  await open.getByRole("radio", { name: "Teren 3" }).click();
  const time = open.getByRole("combobox", { name: "Ora" });
  await expect(time).toHaveAccessibleDescription("Teren 3 e ocupat atunci.");
  await expect(page.getByRole("region").getByText("19:00-20:30")).toBeVisible();
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(time).toBeFocused();
  expect(calendar.changes).toEqual([]);

  await open.getByRole("radio", { name: "60 min" }).click();
  await expect(time).not.toHaveAttribute("aria-invalid");
  await expect(open.getByText("Plata, 120 lei")).toBeVisible();
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(open).toHaveCount(0);
  await expect(
    tile(page, "Ionescu D., 120 lei de încasat, rezervat de jucător, 19:00-20:00, Teren 3"),
  ).toBeVisible();
  await expect(page.getByRole("status").getByText("Modificările sunt salvate")).toBeVisible();
  expect(calendar.changes).toEqual([
    { call: "PATCH b-2-19:00", body: { version: 1, courtId: "court-3", lengthMinutes: 60 } },
  ]);
});

test("a time taken by someone else while the panel is open is not saved", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  await clickSpot(page, 1, "15:15");
  await expect(panel(page, "Joi, 15:00")).toBeVisible();
  const open = page.getByRole("dialog");
  await page.keyboard.type("Maria P.");
  // A WhatsApp booking arrives before the calendar asks again.
  calendar.schedule.bookings.push(
    booking(1, "15:30", "16:30", "Vlad M.", { source: "whatsapp", paid: false }),
  );
  await open.getByRole("button", { name: "Salvează" }).click();
  const time = open.getByRole("combobox", { name: "Ora" });
  await expect(time).toHaveAccessibleDescription("Teren 1 e ocupat atunci.");
  await expect(time).toBeFocused();
  await expect(tile(page, "Vlad M.")).toBeVisible();
  await expect(page.locator("[data-chosen]")).toHaveText("15:00-16:00");

  // 16:30 runs into Club juniori at 17:00, which is known before saving.
  await time.selectOption(String(16 * 60 + 30));
  await expect(time).toHaveAccessibleDescription("Teren 1 e ocupat atunci.");
  // At the same hour as another one, no hours are printed over its name (COURTAL-432).
  await time.selectOption(String(17 * 60));
  await expect(time).toHaveAccessibleDescription("Teren 1 e ocupat atunci.");
  await expect(page.locator("[data-chosen]")).toHaveText("");
  await time.selectOption(String(18 * 60));
  await expect(time).not.toHaveAttribute("aria-invalid");
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(tile(page, "Maria P., 120 lei de încasat, 18:00-19:00")).toBeVisible();
});

test("a time is blocked from the same panel", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  await clickSpot(page, 1, "15:15");
  const open = panel(page, "Joi, 15:00");
  await open.getByRole("radio", { name: "Blocare" }).click();
  await expect(open.getByRole("textbox", { name: "Nume" })).toHaveCount(0);
  await expect(open.getByRole("radio", { name: "Întreținere" })).toBeChecked();
  await open.getByText("Ploaie", { exact: true }).click();
  await open.getByRole("combobox", { name: "Până la" }).selectOption("17:00");
  await expect(page.getByRole("region").getByText("15:00-17:00")).toBeVisible();
  expect((await new AxeBuilder({ page }).include('[role="dialog"]').analyze()).violations).toEqual([]);
  await open.getByRole("button", { name: "Blochează" }).click();
  await expect(tile(page, "Blocat, Ploaie, 15:00-17:00, Teren 1")).toBeVisible();
  await expect(page.getByRole("status").getByText("Terenul e blocat")).toBeVisible();
  expect(calendar.changes).toEqual([
    {
      call: "POST",
      body: { courtId: "court-1", startsAt: "2026-12-17T13:00:00Z", lengthMinutes: 120, reason: "rain" },
    },
  ]);

  // And changed, then opened again.
  await tile(page, "Blocat, Ploaie").click();
  await page
    .getByRole("dialog", { name: "Blocat, Ploaie" })
    .getByRole("button", { name: "Modifică" })
    .click();
  const editing = panel(page, "Modifică");
  await editing.getByText("Altceva", { exact: true }).click();
  await editing.getByRole("button", { name: "Salvează" }).click();
  await expect(tile(page, "Blocat, Altceva, 15:00-17:00")).toBeVisible();
  expect(calendar.changes.at(-1)).toEqual({
    call: "PATCH blocks-new-1",
    body: { version: 1, reason: "other" },
  });
});

test("with the keyboard only: Nu a venit, and cancelling from the panel", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  // Iarina's booking has started: only then is there a "Nu a venit".
  await page.clock.setSystemTime(new Date("2026-12-17T17:10:00Z"));
  await page.goto("/");
  const booked = tile(page, "Iarina");
  await booked.focus();
  await page.keyboard.press("Enter");
  const card = page.getByRole("dialog", { name: "Iarina" });
  await expect(card).toBeFocused();
  const pressOn = async (name: string) => {
    for (let i = 0; i < 16; i += 1) {
      await page.keyboard.press("Tab");
      if ((await page.evaluate(() => document.activeElement?.textContent)) === name) break;
    }
    await expect(page.locator(":focus")).toHaveText(name);
    await page.keyboard.press("Enter");
  };
  await pressOn("Modifică");
  const open = panel(page, "Modifică");
  await expect(open).toBeFocused();
  await pressOn("Nu a venit");
  await expect(open).toHaveCount(0);
  await expect(page.getByRole("status").getByText("Am notat că nu a venit")).toBeVisible();
  expect(calendar.changes).toEqual([{ call: "PATCH b-1-19:00", body: { version: 1, noShow: true } }]);

  await booked.focus();
  await page.keyboard.press("Enter");
  await pressOn("Modifică");
  await expect(open.getByRole("button", { name: "Nu a venit" })).toHaveAttribute("aria-pressed", "true");
  await pressOn("Anulează");
  await expect(page.getByRole("alertdialog")).toContainText(
    "Iarina, joi, 17 decembrie, 19:00-20:00, Teren 1. Terenul devine liber.",
  );
  // Escape answers the question, and leaves the panel open.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(open).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator(":focus")).toHaveText("Nu a venit");
  await pressOn("Anulează");
  await pressOn("Anulează");
  await expect(booked).toHaveCount(0);
  await expect(open).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  expect(calendar.changes.at(-1)).toEqual({ call: "POST b-1-19:00 cancel", body: { version: 2 } });
});

test("a booking changed by someone else first is shown as it is now", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  await tile(page, "Ionescu D.").click();
  await page.getByRole("dialog", { name: "Ionescu D." }).getByRole("button", { name: "Modifică" }).click();
  const open = panel(page, "Modifică");
  await open.getByRole("textbox", { name: "Nume" }).fill("Ionescu Dan");
  calendar.schedule.bookings = calendar.schedule.bookings.map((one) =>
    one.customerName === "Ionescu D." ? { ...one, paid: true, version: 2 } : one,
  );
  await open.getByRole("button", { name: "Salvează" }).click();
  // What a colleague changed is said, and what was typed stays (COURTAL-359).
  await expect(open.getByRole("alert").first()).toHaveText(
    "Altcineva a schimbat între timp: Plătit. Ce ai completat tu a rămas, dar nu e salvat încă.",
  );
  await expect(open.getByRole("radio", { name: "Plătit", exact: true })).toBeChecked();
  await expect(open.getByRole("textbox", { name: "Nume" })).toHaveValue("Ionescu Dan");
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(open).toHaveCount(0);
  expect(calendar.changes.at(-1)?.body).toEqual({ version: 2, customerName: "Ionescu Dan" });
});

test("going back to not paid says what was collected, and asks first (COURTAL-359)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.schedule.bookings.push(
    booking(1, "15:00", "16:00", "Grupa mică", {
      paid: true,
      paidWith: "cash",
      collected: { cashRon: 120, cardRon: 0, otherRon: 0 },
    }),
  );
  await page.goto("/");
  await tile(page, "Grupa mică").click();
  await page.getByRole("dialog", { name: "Grupa mică" }).getByRole("button", { name: "Modifică" }).click();
  const open = panel(page, "Modifică");
  await open.getByText("Neplătit", { exact: true }).click();
  await open.getByRole("button", { name: "Salvează" }).click();
  const question = page.getByRole("alertdialog", { name: "O treci ca neplătită?" });
  await expect(question).toContainText("S-au încasat 120 lei pentru ea.");
  await expectLayoutOk(page, { within: "dialog[open]" });
  await question.getByRole("button", { name: "Rămâne plătită" }).click();
  await expect(open.getByRole("radio", { name: "Numerar" })).toBeChecked();
  expect(calendar.changes).toEqual([]);
  await open.getByText("Neplătit", { exact: true }).click();
  await open.getByRole("button", { name: "Salvează" }).click();
  await question.getByRole("button", { name: "Neplătită" }).click();
  await expect(open).toHaveCount(0);
  expect(calendar.changes.at(-1)?.body).toMatchObject({ version: 1, paid: false });
});

/** Opens the panel for Ionescu D.'s booking. */
async function editIonescu(page: Page) {
  await tile(page, "Ionescu D.").click();
  await page.getByRole("dialog", { name: "Ionescu D." }).getByRole("button", { name: "Modifică" }).click();
  return panel(page, "Modifică");
}

test("a booking moved elsewhere shows as it is now before anything is saved (COURTAL-324)", async ({
  page,
}) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  const open = await editIonescu(page);
  await expect(open.getByRole("combobox", { name: "Ora" })).toHaveValue(String(19 * 60));
  calendar.schedule.bookings = calendar.schedule.bookings.map((one) =>
    one.customerName === "Ionescu D."
      ? { ...one, startsAt: "2026-12-17T12:00:00Z", endsAt: "2026-12-17T13:30:00Z", version: 2 }
      : one,
  );
  // The calendar asks again by itself.
  await page.clock.runFor(31_000);
  await expect(
    open.getByRole("alert").filter({ hasText: "Altcineva a schimbat între timp: Ora: 14:00." }),
  ).toBeVisible();
  await expect(open.getByRole("combobox", { name: "Ora" })).toHaveValue(String(14 * 60));
  expect(calendar.changes).toEqual([]);

  await open.getByRole("textbox", { name: "Nume" }).fill("Ionescu Dan");
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(open).toHaveCount(0);
  expect(calendar.changes).toEqual([
    { call: "PATCH b-2-19:00", body: { version: 2, customerName: "Ionescu Dan" } },
  ]);
});

test("a booking cancelled elsewhere says so and closes, also when saving finds out (COURTAL-324)", async ({
  page,
}) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  const gone = page.getByRole("status").getByText("Rezervarea nu mai e aici. A fost anulată sau mutată.");
  const without = (name: string) =>
    calendar.schedule.bookings.filter(({ customerName }) => customerName !== name);

  const open = await editIonescu(page);
  calendar.schedule.bookings = without("Ionescu D.");
  await page.clock.runFor(31_000);
  await expect(open).toHaveCount(0);
  await expect(gone).toBeVisible();

  // Moved to another day in the panel, and cancelled before it is saved.
  await tile(page, "Iarina").click();
  await page.getByRole("dialog", { name: "Iarina" }).getByRole("button", { name: "Modifică" }).click();
  await open.getByRole("combobox", { name: "Data" }).selectOption("2026-12-18");
  await expect(page.getByRole("heading", { level: 1, name: "Vineri, 18 dec" })).toBeVisible();
  calendar.schedule.bookings = without("Iarina");
  calendar.refuse = 409;
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(open).toHaveCount(0);
  await expect(gone).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Joi, 17 dec" })).toBeVisible();
});

test("a booking moved to another day takes along what was typed (COURTAL-377)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  const moved = { startsAt: "2026-12-18T12:00:00Z", endsAt: "2026-12-18T13:30:00Z" };
  const move = () => {
    calendar.schedule.bookings = calendar.schedule.bookings.map((one) =>
      one.customerName === "Ionescu D." ? { ...one, ...moved, version: one.version + 1 } : one,
    );
  };
  const open = await editIonescu(page);
  await open.getByRole("textbox", { name: "Notă pentru echipă" }).fill("Aduce mingi");
  move();
  await page.clock.runFor(31_000);
  await expect(page.getByRole("heading", { level: 1, name: "Vineri, 18 dec" })).toBeVisible();
  await expect(open.getByRole("alert").filter({ hasText: "Data: Vin 18 dec" })).toContainText(
    "Ce ai completat tu a rămas, dar nu e salvat încă.",
  );
  await expect(open.getByRole("combobox", { name: "Ora" })).toHaveValue(String(14 * 60));
  await expect(open.getByRole("textbox", { name: "Notă pentru echipă" })).toHaveValue("Aduce mingi");
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(open).toHaveCount(0);
  expect(calendar.changes).toEqual([{ call: "PATCH b-2-19:00", body: { version: 2, note: "Aduce mingi" } }]);
});

test("a booking moved or cancelled elsewhere says where it went (COURTAL-377)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  const { bookings } = calendar.schedule;
  const its = bookings.find(({ customerName }) => customerName === "Ionescu D.")!;
  const others = bookings.filter((one) => one !== its);
  const status = page.getByRole("status");

  let open = await editIonescu(page);
  const moved = { startsAt: "2026-12-18T12:00:00Z", endsAt: "2026-12-18T13:30:00Z", version: 2 };
  calendar.schedule.bookings = [...others, { ...its, ...moved }];
  await page.clock.runFor(31_000);
  await expect(open).toHaveCount(0);
  await expect(
    status.getByText("Altcineva a mutat rezervarea: Vin 18 dec, 14:00, Teren 2.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Joi, 17 dec" })).toBeVisible();

  calendar.schedule.bookings = [...others, { ...its, version: 3 }];
  await page.clock.runFor(31_000);
  open = await editIonescu(page);
  await open.getByRole("textbox", { name: "Notă pentru echipă" }).fill("Aduce mingi");
  calendar.schedule.bookings = others;
  calendar.schedule.cancelled = [{ ...its, status: "cancelled", version: 4 }];
  await page.clock.runFor(31_000);
  await expect(open).toHaveCount(0);
  await expect(
    status.getByText("Altcineva a anulat rezervarea. Ce ai schimbat nu s-a salvat.", { exact: true }),
  ).toBeVisible();
});

const hourly = (perHourRon: number, memberPerHourRon: number) => ({
  prices: [
    {
      courtIds: [],
      weekdays: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const,
      fromTime: "07:00",
      toTime: "23:00",
      firstDay: null,
      lastDay: null,
      perHourRon,
      memberPerHourRon,
    },
  ],
  extras: [],
});

test("an open calendar gets the prices a colleague changed (COURTAL-377)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.prices = hourly(150, 130) as unknown as typeof calendar.prices;
  await page.goto("/");
  await expect(tile(page, "Iarina")).toBeVisible();
  calendar.prices = hourly(111, 111) as unknown as typeof calendar.prices;
  await clickSpot(page, 1, "15:15");
  const open = panel(page, "Joi, 15:00");
  await expect(open.getByText("Plata, 111 lei", { exact: true })).toBeVisible();
  await page.keyboard.type("Maria P.");
  // In the very moment of saving: said, because it was not on the screen.
  calendar.prices = hourly(90, 90) as unknown as typeof calendar.prices;
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(
    page.getByRole("status").getByText("Rezervarea e în calendar. Prețul s-a schimbat între timp: 90 lei."),
  ).toBeVisible();
});

test("a booking from before the membership can take the member price (COURTAL-377)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.prices = hourly(120, 100) as unknown as typeof calendar.prices;
  calendar.members = [
    { id: "m-1", name: "Iarina", phone: "+40700000131", firstDay: "2026-12-01", lastDay: "2026-12-31" },
  ];
  await page.goto("/");
  await tile(page, "Iarina").click();
  await page.getByRole("dialog", { name: "Iarina" }).getByRole("button", { name: "Modifică" }).click();
  const open = page.getByRole("dialog");
  await expect(
    open.getByText("Rezervarea a fost făcută înainte de abonament, la prețul întreg."),
  ).toBeVisible();
  await expect(open.getByText("Plata, 120 lei", { exact: true })).toBeVisible();
  await open.getByRole("checkbox", { name: "Pune prețul cu abonament, 100 lei" }).check();
  await expect(open.getByText("Plata, 100 lei, preț cu abonament")).toBeVisible();
  await expectLayoutOk(page, { within: '[role="dialog"]' });
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(open).toHaveCount(0);
  expect(calendar.changes).toEqual([{ call: "PATCH b-1-19:00", body: { version: 1, usualPrice: true } }]);
  await expect(
    page.getByRole("status").getByText("Modificările sunt salvate", { exact: true }),
  ).toBeVisible();
});

test("staff book at any half hour and for any length (COURTAL-378)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.venue.bookingRules = { ...calendar.venue.bookingRules, slotStepMinutes: 60 };
  await page.goto("/");
  await clickSpot(page, 1, "10:45");
  // Its name follows the hour.
  const open = page.getByRole("dialog");
  await expect(open).toHaveAccessibleName("Joi, 10:30");
  await open.getByRole("combobox", { name: "Ora" }).selectOption(String(11 * 60 + 30));
  await open.getByRole("radio", { name: "Alta" }).click();
  await open.getByRole("combobox", { name: "Durata" }).selectOption("150");
  await expect(open.getByText("Plata, 300 lei")).toBeVisible();
  await expectLayoutOk(page, { within: '[role="dialog"]' });
  await page.getByRole("textbox", { name: "Nume" }).fill("Maria P.");
  await page.getByRole("dialog").getByRole("button", { name: "Salvează" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(calendar.changes).toMatchObject([
    { call: "POST", body: { startsAt: "2026-12-17T09:30:00Z", lengthMinutes: 150 } },
  ]);
});

test("one court is blocked all day around its bookings (COURTAL-378)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  const own = calendar.schedule.bookings.filter(({ courtId }) => courtId === "court-1");
  await page.goto("/");
  await clickSpot(page, 1, "15:15");
  await panel(page, "Joi, 15:00").getByRole("radio", { name: "Blocare" }).click();
  const open = page.getByRole("dialog");
  await open.getByRole("checkbox", { name: "Toată ziua" }).click();
  await expect(open.getByRole("listitem")).toContainText("Teren 1 (");
  await open.getByRole("button", { name: "Blochează" }).click();
  await expect(page.getByRole("status").getByText("Orele sunt blocate")).toBeVisible();
  const { blocks } = calendar.schedule;
  const its = blocks.filter(({ courtId, seriesId }) => courtId === "court-1" && seriesId !== null);
  expect(its.length).toBeGreaterThan(1);
  for (const booked of own) {
    expect(its.some((one) => one.startsAt < booked.endsAt && booked.startsAt < one.endsAt)).toBe(false);
  }
});

test("a block on every court shows on all of them, under what is booked (COURTAL-380)", async ({ page }) => {
  await setUpCalendar(page);
  await page.goto("/");
  await clickSpot(page, 1, "15:15");
  await panel(page, "Joi, 15:00").getByRole("radio", { name: "Blocare" }).click();
  const open = page.getByRole("dialog");
  await open.getByRole("checkbox", { name: "Toată ziua" }).click();
  await open.getByRole("checkbox", { name: "Pe toate terenurile" }).click();
  const chosen = page.getByRole("region").getByText("Toată ziua", { exact: true });
  await expect(chosen).toHaveCount(3);
  // The booking is what is under the mouse, not the colour of the block.
  const box = (await tile(page, "David B.").boundingBox())!;
  const seen = await page.evaluate(
    ([x, y]) => document.elementsFromPoint(x, y)[0]?.closest("[data-item]")?.getAttribute("aria-label"),
    [box.x + 20, box.y + 12],
  );
  expect(seen).toContain("David B.");
});

test("a booking saved late in the evening comes into view (COURTAL-380)", async ({ page }) => {
  await setUpCalendar(page);
  await page.setViewportSize({ width: 1280, height: 640 });
  await page.goto("/");
  await clickSpot(page, 3, "15:15");
  const open = page.getByRole("dialog");
  await open.getByRole("combobox", { name: "Ora" }).selectOption(String(23 * 60));
  await open.getByRole("textbox", { name: "Nume" }).fill("Maria P.");
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(open).toHaveCount(0);
  await expect(tile(page, "Maria P.")).toBeInViewport({ ratio: 0.9 });
});

test("many courts and lengths become lists, and still fit", async ({ page }) => {
  const calendar = await setUpCalendar(page, 6);
  calendar.schedule.bookings = [];
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "Teren 6" })).toBeAttached();
  await page.getByRole("button", { name: "Rezervare" }).click();
  const open = panel(page, "Joi, 14:30");
  await expect(open.getByRole("combobox", { name: "Teren" })).toHaveValue("court-1");
  await expectLayoutOk(page, { within: '[role="dialog"]' });
  await expectLayoutOk(page);
});

test("a day far ahead is the date the panel shows and saves (COURTAL-322)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/?date=2027-05-04");
  await expect(page.getByRole("heading", { level: 1, name: "Marți, 4 mai" })).toBeVisible();
  await expect(page.locator("[data-spots]")).toHaveCount(3);
  const spot = await spotAt(page, 1, "10:15");
  await page.mouse.click(spot.x, spot.y);
  const open = panel(page, "Marți, 10:00");
  const date = open.getByRole("combobox", { name: "Data" });
  await expect(date).toHaveValue("2027-05-04");
  await expect(date.locator("option:checked")).toHaveText("Mar 4 mai");
  await page.keyboard.type("Maria P.");
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(open).toHaveCount(0);
  expect(calendar.changes).toMatchObject([{ call: "POST", body: { startsAt: "2027-05-04T07:00:00Z" } }]);
});

test.describe("what was typed is kept (COURTAL-326)", () => {
  const question = (page: Page) => page.getByRole("alertdialog", { name: "Renunți la ce ai completat?" });

  test("a click on a free spot moves the booking there, and the rest keeps it for later (COURTAL-411)", async ({
    page,
  }) => {
    const calendar = await setUpCalendar(page);
    await page.goto("/");
    await clickSpot(page, 1, "15:15");
    const open = page.getByRole("dialog", { name: /^(Joi|Vineri), / });
    await page.keyboard.type("Maria P.");
    await open.getByRole("textbox", { name: "Telefon" }).fill("0700 000 150");
    await open.getByRole("radio", { name: "90 min" }).click();

    await clickSpot(page, 3, "14:15");
    await expect(open).toHaveAccessibleName("Joi, 14:00");
    await expect(open.getByRole("radio", { name: "Teren 3" })).toBeChecked();
    await expect(open.getByRole("textbox", { name: "Nume" })).toHaveValue("Maria P.");
    await expect(open.getByRole("textbox", { name: "Telefon" })).toHaveValue("0700 000 150");
    await expect(open.getByRole("radio", { name: "90 min" })).toBeChecked();

    const line = page.getByText("Rezervare neterminată: Maria P.");
    // Another day, another booking, Escape and the close button.
    const ways = {
      "another day": () => page.getByRole("button", { name: "Ziua următoare" }).click(),
      "another booking": () => tile(page, "Iarina").click(),
      Escape: () => page.keyboard.press("Escape"),
      "the close button": () => open.getByRole("button", { name: "Închide" }).click(),
    };
    for (const [way, leave] of Object.entries(ways)) {
      await leave();
      await expect(open, way).toHaveCount(0);
      await expect(line).toBeVisible();
      await page.getByRole("button", { name: "Continuă" }).click();
      await expect(line).toHaveCount(0);
      await expect(open.getByRole("textbox", { name: "Nume" })).toHaveValue("Maria P.");
      await expect(open.getByRole("textbox", { name: "Telefon" })).toHaveValue("0700 000 150");
      await expect(open.getByRole("radio", { name: "Teren 3" })).toBeChecked();
      await expect(open.getByRole("radio", { name: "90 min" })).toBeChecked();
      await expect(page.getByRole("heading", { level: 1, name: "Joi, 17 dec" })).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(1);
    }
    // Also after a reload. There is room for one: a second one asks, as anything else that is typed.
    await page.keyboard.press("Escape");
    await page.reload();
    await expect(line).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await clickSpot(page, 1, "15:15");
    await page.keyboard.type("Dan P.");
    await page.keyboard.press("Escape");
    await fadedIn(question(page));
    expect((await new AxeBuilder({ page }).include("dialog[open]").analyze()).violations).toEqual([]);
    await question(page).getByRole("button", { name: "Renunță" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Saved, or dropped on purpose, it is gone for good.
    await page.getByRole("button", { name: "Continuă" }).click();
    await open.getByRole("button", { name: "Salvează" }).click();
    await expect(open).toHaveCount(0);
    await expect(line).toHaveCount(0);
    expect(calendar.changes).toMatchObject([
      { call: "POST", body: { customerName: "Maria P.", lengthMinutes: 90 } },
    ]);
    await clickSpot(page, 1, "15:15");
    await page.keyboard.type("Dan P.");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Renunță" }).click();
    await expect(page.getByText(/Rezervare neterminată/)).toHaveCount(0);
    await page.reload();
    await expect(tile(page, "Iarina")).toBeVisible();
    await expect(page.getByText(/Rezervare neterminată/)).toHaveCount(0);
  });

  test("an untouched panel closes at once, and a booking with changes asks", async ({ page }) => {
    const calendar = await setUpCalendar(page);
    // Iarina's booking has started: only then is there a "Nu a venit".
    await page.clock.setSystemTime(new Date("2026-12-17T17:10:00Z"));
    await page.goto("/");
    await clickSpot(page, 1, "15:15");
    await tile(page, "Iarina").click();
    await expect(panel(page, "Joi, 15:00")).toHaveCount(0);
    await page.getByRole("dialog", { name: "Iarina" }).getByRole("button", { name: "Modifică" }).click();
    const open = panel(page, "Modifică");

    // "Nu a venit" would drop the new name.
    await open.getByRole("textbox", { name: "Nume" }).fill("Iarina B.");
    await open.getByRole("button", { name: "Nu a venit" }).click();
    await question(page).getByRole("button", { name: "Continuă" }).click();
    expect(calendar.changes).toEqual([]);

    // A free spot moves the booking, with its new name.
    await clickSpot(page, 3, "14:15");
    await expect(open.getByRole("combobox", { name: "Ora" })).toHaveValue(String(14 * 60));
    await open.getByRole("button", { name: "Salvează" }).click();
    await expect(open).toHaveCount(0);
    expect(calendar.changes).toMatchObject([
      { body: { courtId: "court-3", startsAt: "2026-12-17T12:00:00Z", customerName: "Iarina B." } },
    ]);

    // With nothing changed, a free spot starts a new booking.
    await tile(page, "Andrei M.").click();
    await page.getByRole("dialog", { name: "Andrei M." }).getByRole("button", { name: "Modifică" }).click();
    await clickSpot(page, 1, "15:15");
    await expect(open).toHaveCount(0);
    await expect(panel(page, "Joi, 15:00").getByRole("textbox", { name: "Nume" })).toHaveValue("");
  });
});

test.describe("the panel says what staff need to know (COURTAL-328)", () => {
  const edit = async (page: Page, name: string) => {
    await tile(page, name).click();
    await page.getByRole("dialog", { name }).getByRole("button", { name: "Modifică" }).click();
    return panel(page, "Modifică");
  };

  test("a player who did not come, only once the booking has started", async ({ page }) => {
    await setUpCalendar(page);
    await page.goto("/");
    await tile(page, "Iarina").click();
    const soon = page.getByRole("dialog", { name: "Iarina" });
    await expect(soon.getByRole("button", { name: "Modifică" })).toBeVisible();
    await expect(soon.getByRole("button", { name: "Nu a venit" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    const coming = await edit(page, "Iarina");
    await expect(coming.getByRole("button", { name: "Anulează" })).toBeVisible();
    await expect(coming.getByRole("button", { name: "Nu a venit" })).toHaveCount(0);
    await page.keyboard.press("Escape");

    const started = await edit(page, "Popescu A.");
    await started.getByRole("button", { name: "Nu a venit" }).click();
    await tile(page, "Popescu A., Nu a venit, Plătit, 08:00-09:00").click();
    // Also on the card, where it can be taken back (COURTAL-352).
    const missed = page
      .getByRole("dialog", { name: "Popescu A." })
      .getByRole("button", { name: "Nu a venit" });
    await expect(missed).toHaveAttribute("aria-pressed", "true");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await missed.click();
    await expect(missed).toHaveAttribute("aria-pressed", "false");
    await expect(tile(page, "Popescu A., Plătit, 08:00-09:00")).toBeVisible();
  });

  test("a time the court is closed can be saved, after a note", async ({ page }) => {
    const calendar = await setUpCalendar(page);
    await page.goto("/");
    await clickSpot(page, 1, "15:15");
    const open = panel(page, "Joi, 23:00");
    const note = page.getByRole("dialog").getByText("Teren 1 e închis atunci. Poți salva oricum.");
    await expect(note).toHaveCount(0);
    await page
      .getByRole("dialog")
      .getByRole("combobox", { name: "Ora" })
      .selectOption(String(23 * 60));
    await expect(note).toBeVisible();
    await open.getByRole("textbox", { name: "Nume" }).fill("Maria P.");
    await open.getByRole("button", { name: "Salvează" }).click();
    await expect(open).toHaveCount(0);
    expect(calendar.changes).toHaveLength(1);
  });

  test("moving a WhatsApp booking says that the player gets a message", async ({ page }) => {
    await setUpCalendar(page);
    await page.goto("/");
    const message = page.getByText("Jucătorul primește un mesaj pe WhatsApp cu schimbarea.");
    let open = await edit(page, "Ionescu D.");
    await open.getByRole("radio", { name: "Numerar" }).click();
    await expect(message).toHaveCount(0);
    await open.getByRole("combobox", { name: "Ora" }).selectOption(String(16 * 60));
    await expect(message).toBeVisible();
    await open.getByRole("button", { name: "Salvează" }).click();
    await expect(open).toHaveCount(0);

    open = await edit(page, "Iarina");
    await open.getByRole("combobox", { name: "Ora" }).selectOption(String(15 * 60));
    await expect(message).toHaveCount(0);
  });
});

test("a member is quoted the price for members (COURTAL-323)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.prices = {
    prices: [
      {
        courtIds: [],
        weekdays: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
        fromTime: "07:00",
        toTime: "23:00",
        firstDay: null,
        lastDay: null,
        perHourRon: 150,
        memberPerHourRon: 130,
      },
    ],
    extras: [],
  };
  calendar.members = [
    { id: "m-1", name: "Maria P.", phone: "+40700000150", firstDay: "2026-11-01", lastDay: "2026-12-31" },
  ];
  await page.goto("/");
  await clickSpot(page, 1, "15:15");
  const open = page.getByRole("dialog");
  await expect(open.getByText("Plata, 150 lei", { exact: true })).toBeVisible();
  await open.getByRole("textbox", { name: "Telefon" }).fill("0700 000 150");
  await expect(open.getByText("Plata, 130 lei, preț cu abonament")).toBeVisible();
  await open.getByRole("radio", { name: "90 min" }).click();
  await expect(open.getByText("Plata, 195 lei, preț cu abonament")).toBeVisible();
  // The membership has ended by then.
  await open.getByRole("combobox", { name: "Data" }).selectOption("2027-01-04");
  await expect(open.getByText("Plata, 225 lei", { exact: true })).toBeVisible();
});

test("Rezervare says when it is on another day, and Enter saves (COURTAL-330)", async ({ page }) => {
  const calendar = await setUpCalendar(page, 1);
  calendar.closed = "Sărbătoare";
  calendar.closedOn = "2026-12-17";
  await page.goto("/");
  await expect(page.getByText("Sărbătoare")).toBeVisible();
  await page.getByRole("button", { name: "Rezervare" }).click();
  const open = page.getByRole("dialog");
  await expect(open).toHaveAccessibleName("Vineri, 07:00");
  const note = open.getByText("Joi, 17 dec e închis. Aceasta e următoarea oră liberă.");
  await expect(note).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Vineri, 18 dec" })).toBeVisible();
  await open.getByRole("combobox", { name: "Ora" }).selectOption(String(10 * 60));
  await expect(note).toHaveCount(0);

  await open.getByRole("textbox", { name: "Nume" }).press("Enter");
  await expect(open.getByText("Scrie cine a rezervat.")).toBeVisible();
  expect(calendar.changes).toEqual([]);
  await open.getByRole("textbox", { name: "Nume" }).fill("Maria P.");
  await open.getByRole("textbox", { name: "Nume" }).press("Enter");
  await expect(open).toHaveCount(0);
  expect(calendar.changes).toHaveLength(1);
});

test("Rezervare skips an hour that is taken on a day that is not shown (COURTAL-391)", async ({ page }) => {
  const calendar = await setUpCalendar(page, 1);
  calendar.closed = "Sărbătoare";
  calendar.closedOn = "2026-12-17";
  calendar.elsewhere = [
    booking(1, "07:00", "08:00", "Fam. Mureșan", {
      id: "b-tomorrow",
      startsAt: "2026-12-18T05:00:00Z",
      endsAt: "2026-12-18T06:00:00Z",
    }),
  ];
  await page.goto("/");
  await expect(page.getByText("Sărbătoare")).toBeVisible();
  await page.getByRole("button", { name: "Rezervare" }).click();
  await expect(page.getByRole("dialog")).toHaveAccessibleName("Vineri, 08:00");
});

test("a booking past midnight shows on both its days (COURTAL-330)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.schedule.bookings.push(
    booking(1, "22:30", "23:30", "Târziu", { endsAt: "2026-12-17T23:30:00Z", lengthMinutes: 180 }),
  );
  await page.goto("/");
  await expect(tile(page, "Târziu")).toBeVisible();
  await page.getByRole("button", { name: "Ziua următoare" }).click();
  await expect(tile(page, "Târziu, Plătit, 22:30-01:30")).toBeVisible();
});

/** The same time as `one`, some weeks later. */
const weeksLater = (one: ReturnType<typeof booking>, weeks: number) => ({
  ...one,
  id: `${one.id}-${weeks}`,
  startsAt: new Date(Date.parse(one.startsAt) + weeks * 7 * 86_400_000).toISOString(),
  endsAt: new Date(Date.parse(one.endsAt) + weeks * 7 * 86_400_000).toISOString(),
});

test("a booking repeats every week, without the weeks that are taken", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.elsewhere.push(weeksLater(booking(1, "15:00", "16:00", "Pop A."), 2));
  calendar.closedDays = ["2026-12-24"];
  await page.goto("/");
  await clickSpot(page, 1, "15:15");
  const open = panel(page, "Joi, 15:00");
  await page.keyboard.type("Grupa mică");
  await open.getByRole("checkbox", { name: "Se repetă săptămânal" }).check();
  await expect(open.getByText("8 rezervări, ultima pe")).toBeVisible();
  await open.getByLabel("Până în ziua").fill("2026-12-20");
  await expect(open.getByLabel("Până în ziua")).toHaveAccessibleDescription(/^Alege o zi între/);
  await open.getByLabel("Până în ziua").fill("2027-01-08");
  await expect(open.getByText("3 rezervări, ultima pe")).toBeVisible();
  await expect(open.getByText(/^Teren 1 e ocupat pe 31 dec/)).toBeVisible();
  await expect(open.getByText(/^Teren 1 e închis pe 24 dec.*Poți salva oricum/)).toBeVisible();
  const firstOnly = open.getByText("Doar prima săptămână se trece ca plătită.");
  await expect(firstOnly).toHaveCount(0);
  await open.getByRole("radio", { name: "Numerar" }).check({ force: true });
  await expect(firstOnly).toBeVisible();
  await expectLayoutOk(page, { within: '[role="dialog"]' });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(open).toHaveCount(0);
  await expect(page.getByRole("status").getByText("Rezervările sunt în calendar")).toBeVisible();
  expect(calendar.changes).toHaveLength(1);
  expect(calendar.changes[0]).toMatchObject({
    call: "POST weekly",
    body: { customerName: "Grupa mică", until: "2027-01-08", skip: ["2026-12-31"], lengthMinutes: 60 },
  });
  await tile(page, "Grupa mică").click();
  await expect(page.getByRole("dialog").getByText("Se repetă săptămânal")).toBeVisible();
});

test("a booking that repeats changes and is cancelled alone, or with the next ones", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.schedule.bookings.push(booking(1, "15:00", "16:00", "Grupa mică", { seriesId: "series-1" }));
  calendar.elsewhere.push(weeksLater(booking(3, "15:00", "16:00", "Pop A."), 1));
  calendar.elsewhere.push(
    weeksLater(
      booking(1, "15:00", "16:00", "Grupa mică", {
        seriesId: "series-1",
        paid: true,
        collected: { cashRon: 120, cardRon: 0, otherRon: 0 },
      }),
      2,
    ),
  );
  await page.goto("/");
  await tile(page, "Grupa mică").click();
  await page.getByRole("dialog", { name: "Grupa mică" }).getByRole("button", { name: "Modifică" }).click();
  const open = panel(page, "Modifică");
  await expect(open.getByRole("radio", { name: "Doar aceasta" })).toBeChecked();
  await open.getByRole("radio", { name: "Și următoarele" }).click();
  await open.getByRole("radio", { name: "Teren 3" }).click();
  await expect(open.getByText(/^Teren 3 e ocupat pe 24 dec/)).toBeVisible();
  await expectLayoutOk(page, { within: '[role="dialog"]' });
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(open).toHaveCount(0);
  expect(calendar.changes).toEqual([
    {
      call: "PATCH b-1-15:00",
      body: { version: 1, courtId: "court-3", following: true, skip: ["2026-12-24"] },
    },
  ]);

  await tile(page, "Grupa mică").click();
  await page.getByRole("dialog", { name: "Grupa mică" }).getByRole("button", { name: "Anulează" }).click();
  const question = page.getByRole("alertdialog", { name: "Anulezi rezervarea?" });
  await question.getByRole("checkbox", { name: "Și în săptămânile următoare" }).check();
  await expect(question).toContainText(
    /Se anulează \d+ rezervări, ultima .+\. S-au încasat 240 lei pentru toate\./,
  );
  await expectLayoutOk(page, { within: "dialog[open]" });
  await question.getByRole("button", { name: "Anulează" }).click();
  await expect(page.getByRole("status").getByText("Rezervările au fost anulate")).toBeVisible();
  expect(calendar.changes.at(-1)).toEqual({
    call: "POST b-1-15:00 cancel",
    body: { version: 2, following: true },
  });
});

test("a lesson every week leaves the taken days alone and lists them (COURTAL-333)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.elsewhere = [
    {
      ...booking(1, "15:00", "16:00", "Vlad M."),
      startsAt: "2026-12-24T13:00:00Z",
      endsAt: "2026-12-24T14:00:00Z",
    },
  ];
  await page.goto("/");
  await clickSpot(page, 1, "15:15");
  const open = panel(page, "Joi, 15:00");
  await open.getByRole("radio", { name: "Blocare" }).click();
  await open.getByText("Altceva", { exact: true }).click();
  await open.getByRole("combobox", { name: "Până la" }).selectOption("16:00");
  await open.getByRole("radio", { name: "Săptămânal" }).click();
  await open.getByLabel("Până în ziua").fill("2026-12-31");
  await expect(open.getByText("Se blochează de 2 ori.")).toBeVisible();
  await expect(open.getByRole("listitem")).toHaveCount(1);
  await expect(open.getByRole("listitem")).toContainText("Teren 1 (15:00-16:00)");
  await expectLayoutOk(page, { within: '[role="dialog"]' });
  expect((await new AxeBuilder({ page }).include('[role="dialog"]').analyze()).violations).toEqual([]);
  await open.getByRole("button", { name: "Blochează" }).click();
  await expect(page.getByRole("status").getByText("Orele sunt blocate")).toBeVisible();
  expect(calendar.changes).toHaveLength(1);
  expect(calendar.changes[0]).toMatchObject({
    call: "POST series",
    body: {
      courtIds: ["court-1"],
      reason: "other",
      startsAt: "2026-12-17T13:00:00Z",
      lengthMinutes: 60,
      every: "week",
      until: "2026-12-31",
    },
  });

  // Opened again from this one on.
  await tile(page, "Blocat, Altceva, 15:00-16:00").click();
  const card = page.getByRole("dialog", { name: "Blocat, Altceva" });
  await card.getByRole("checkbox", { name: "Și următoarele, pe toate terenurile lui" }).click();
  await card.getByRole("button", { name: "Deblochează" }).click();
  await expect(tile(page, "Blocat, Altceva")).toHaveCount(0);
  expect(calendar.schedule.blocks.filter(({ seriesId }) => seriesId !== null)).toEqual([]);
});

test("a tournament closes every court for whole days (COURTAL-333)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  await clickSpot(page, 1, "15:15");
  const open = panel(page, "Joi, 15:00");
  await open.getByRole("radio", { name: "Blocare" }).click();
  await open.getByRole("combobox", { name: "Data" }).selectOption("2026-12-19");
  await page.getByRole("dialog").getByRole("checkbox", { name: "Toată ziua" }).click();
  const now = page.getByRole("dialog");
  await expect(now.getByRole("combobox", { name: "De la" })).toHaveCount(0);
  await now.getByRole("checkbox", { name: "Pe toate terenurile" }).click();
  await now.getByRole("radio", { name: "Zilnic" }).click();
  await expect(now.getByText("Se blochează de 6 ori.")).toBeVisible();
  await now.getByRole("button", { name: "Blochează" }).click();
  await expect(page.getByRole("status").getByText("Orele sunt blocate")).toBeVisible();
  expect(calendar.changes[0]).toMatchObject({
    body: {
      courtIds: ["court-1", "court-2", "court-3"],
      startsAt: "2026-12-18T22:00:00Z",
      lengthMinutes: 1440,
      every: "day",
      until: "2026-12-20",
    },
  });
});

test("a whole day is blocked around its bookings, and opened again in one go (COURTAL-360)", async ({
  page,
}) => {
  const calendar = await setUpCalendar(page);
  const own = calendar.schedule.bookings.filter(({ courtId }) => courtId === "court-1");
  await page.goto("/");
  await clickSpot(page, 1, "15:15");
  await panel(page, "Joi, 15:00").getByRole("radio", { name: "Blocare" }).click();
  const open = page.getByRole("dialog");
  await open.getByRole("checkbox", { name: "Toată ziua" }).click();
  await open.getByRole("checkbox", { name: "Pe toate terenurile" }).click();
  await expect(open.getByText("Se blochează de 3 ori.")).toBeVisible();
  await expect(open.getByRole("listitem")).toContainText("Teren 1 (");
  await expectLayoutOk(page, { within: '[role="dialog"]' });
  await open.getByRole("button", { name: "Blochează" }).click();
  await expect(page.getByRole("status").getByText("Orele sunt blocate")).toBeVisible();
  const parts = () =>
    calendar.schedule.blocks.filter(({ courtId, seriesId }) => courtId === "court-1" && seriesId !== null);
  expect(parts().length).toBeGreaterThan(1);
  for (const booked of own) {
    expect(parts().some((one) => one.startsAt < booked.endsAt && booked.startsAt < one.endsAt)).toBe(false);
  }
});

test("a booking can have a price of its own, and go back to the usual one (COURTAL-333)", async ({
  page,
}) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  let open = await editIonescu(page);
  const price = () => open.getByRole("textbox", { name: "Alt preț, lei" });
  await price().fill("12,5");
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(open.getByText("Scrie prețul în lei, fără zecimale.")).toBeVisible();
  await expect(price()).toBeFocused();
  await price().fill("150");
  await expect(open.getByText("Plata, 150 lei")).toBeVisible();
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(tile(page, "Ionescu D., 150 lei de încasat")).toBeVisible();
  expect(calendar.changes.at(-1)?.body).toEqual({ version: 1, priceRon: 150 });

  open = await editIonescu(page);
  await expect(price()).toHaveValue("150");
  await price().fill("");
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(open).toHaveCount(0);
  expect(calendar.changes.at(-1)?.body).toEqual({ version: 2, usualPrice: true });
});
