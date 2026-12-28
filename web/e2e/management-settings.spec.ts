import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { booking, fadedIn, setUpCalendar } from "./calendar-fixtures";
import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * The calendar's Settings: the courts (designs 9 to 11, COURTAL-241), the opening hours and how players book
 * (COURTAL-242), and the prices by hour (COURTAL-335). The backend is a stand-in that keeps what is
 * saved (calendar-fixtures.ts).
 */
const PORT = process.env.E2E_PORT ?? 3100;

test.use({
  baseURL: `http://management.localhost:${PORT}`,
  locale: "ro-RO",
  viewport: { width: 1280, height: 800 },
  isMobile: false,
  hasTouch: false,
});

test.beforeEach(async ({ context }, testInfo) => {
  const projects = ["android-large", "desktop", "iphone-kit-size", "text-zoom-200"];
  test.skip(!projects.includes(testInfo.project.name), "Runs at computer sizes, once per browser engine.");
  await context.addCookies([
    { name: "courtal_session", value: "e2e", url: `http://management.localhost:${PORT}` },
  ]);
});

const row = (page: Page, name: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 2, name, exact: true }) });
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });

async function expectGood(page: Page) {
  await expectLayoutOk(page);
  expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id)).toEqual([]);
}

test("a court is added with one click from Settings, and is in the calendar", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/settings");
  await expect(row(page, "Teren 3")).toContainText("Zgură");
  await expect(row(page, "Teren 3")).toContainText("07:00-23:00");
  await expect(row(page, "Teren 3")).toContainText("120 lei pe oră");
  await expectGood(page);

  await page.getByRole("button", { name: "Adaugă teren" }).click();
  await expect(page.getByText("Teren 4 e în calendar")).toBeVisible();
  expect(calendar.changes).toEqual([
    {
      call: "POST courts",
      body: {
        name: "Teren 4",
        sportIds: ["tennis"],
        surface: "clay",
        indoor: false,
        pricePerHourRon: 120,
        openingHours: null,
      },
    },
  ]);
  // Its row is open with the name marked, so typing replaces it.
  await expect(field(page, "Nume")).toBeFocused();
  await expectGood(page);
  await page.keyboard.type("Central");
  await field(page, "Sport").selectOption({ label: "Padel" });
  await expect(field(page, "Suprafață")).toHaveValue("artificial_grass");
  await field(page, "Acoperire").selectOption({ label: "Acoperit" });
  await field(page, "Preț pe oră, lei").fill("150 lei");
  await page.keyboard.press("Enter");
  await expect(row(page, "Central")).toContainText("Padel, Acoperit");
  await expect(row(page, "Central")).toContainText("150 lei pe oră");
  await expect(page.getByRole("button", { name: "Modifică Central" })).toBeFocused();

  await page.getByRole("link", { name: "Rezervări", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Central" })).toBeVisible();
});

test("taking back a court that was just added", async ({ page }) => {
  await setUpCalendar(page);
  await page.goto("/settings");
  await page.getByRole("button", { name: "Adaugă teren" }).click();
  await page.getByRole("status").getByRole("button", { name: "Renunță" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(3);
  await expect(field(page, "Nume")).toHaveCount(0);

  // Also from its own row (COURTAL-378), but not once it was saved.
  await page.getByRole("button", { name: "Adaugă teren" }).click();
  await expect(field(page, "Nume")).toHaveValue("Teren 4");
  await page.getByRole("listitem").getByRole("button", { name: "Renunță" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(3);
  await expect(field(page, "Nume")).toHaveCount(0);

  await page.getByRole("button", { name: "Adaugă teren" }).click();
  await page.getByRole("listitem").getByRole("button", { name: "Gata" }).click();
  await expect(field(page, "Nume")).toHaveCount(0);
  await row(page, "Teren 4").getByRole("button").first().click();
  await page.getByRole("listitem").getByRole("button", { name: "Renunță" }).click();
  await expect(row(page, "Teren 4")).toBeVisible();
});

test("the very first court needs only its price", async ({ page }) => {
  const calendar = await setUpCalendar(page, 0);
  await page.goto("/settings");
  await expect(page.getByText("Scrie prețul și primul teren e gata.")).toBeVisible();
  await expect(field(page, "Preț pe oră, lei")).toBeFocused();
  await expectGood(page);
  await page.getByRole("button", { name: "Gata" }).click();
  await expect(page.getByText("Scrie prețul ca număr întreg.")).toBeVisible();
  await page.keyboard.type("90");
  await page.keyboard.press("Enter");
  await expect(row(page, "Teren 1")).toContainText("90 lei pe oră");
  expect(calendar.changes.map(({ call }) => call)).toEqual(["POST courts"]);
});

test("a court's own hours, and the bookings they leave outside", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.outside = [booking(1, "19:00", "20:00", "Iarina")];
  await page.goto("/settings");
  await page.getByRole("button", { name: "Modifică Teren 1" }).click();
  await field(page, "Program").selectOption({ label: "Program propriu" });
  await page.getByRole("radio", { name: "Pe zile" }).click();
  await field(page, "Luni, închide la").selectOption("18:00");
  await page.getByRole("group", { name: "Marți" }).getByRole("button", { name: "Adaugă o pauză" }).click();
  await page.getByRole("checkbox", { name: "Duminică" }).uncheck();
  await expect(page.getByRole("group", { name: "Duminică" })).toContainText("Închis");
  await expectGood(page);
  await page.getByRole("button", { name: "Gata" }).click();

  await expect(row(page, "Teren 1")).toContainText("Diferă pe zile");
  const saved = calendar.changes[0].body as {
    openingHours: { days: { weekday: string; hours: object[] }[] };
  };
  const hours = Object.fromEntries(saved.openingHours.days.map((day) => [day.weekday, day.hours]));
  expect(hours.mon).toEqual([{ opensAt: "07:00", closesAt: "18:00" }]);
  expect(hours.tue).toEqual([
    { opensAt: "07:00", closesAt: "13:00" },
    { opensAt: "15:00", closesAt: "23:00" },
  ]);
  expect(hours.sun).toEqual([]);

  await expect(page.getByText("O rezervare rămâne în afara programului")).toBeVisible();
  await expect(page.getByText("19:00-20:00, Teren 1, Iarina")).toBeVisible();
  await expectGood(page);
  await page.getByRole("button", { name: "Am înțeles" }).click();
  await expect(page.getByText("O rezervare rămâne în afara programului")).toHaveCount(0);
});

test("the order of the courts, and nothing typed is lost when another row opens", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/settings");
  await page.getByRole("button", { name: "Modifică Teren 3" }).click();
  await page.getByRole("button", { name: "Mută Teren 3 mai sus" }).click();
  await expect
    .poll(() => calendar.venue.courts.map(({ id }) => id))
    .toEqual(["court-1", "court-3", "court-2"]);
  await field(page, "Nume").fill("Terenul mic");
  await page.getByRole("button", { name: "Modifică Teren 1" }).click();
  await expect(row(page, "Terenul mic")).toBeVisible();
  await expect(field(page, "Nume")).toHaveValue("Teren 1");
  // Escape leaves a court as it was.
  await field(page, "Nume").fill("Altceva");
  await page.keyboard.press("Escape");
  await expect(row(page, "Teren 1")).toBeVisible();
  expect(calendar.changes.map(({ call }) => call)).toEqual(["PUT court-order", "PUT court-3"]);
});

test("a court with bookings to come stays until they are moved", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.coming = 21;
  await page.goto("/settings");
  await page.getByRole("button", { name: "Modifică Teren 2" }).click();
  const remove = page.getByRole("button", { name: "Scoate terenul" });
  const ask = page.getByRole("alertdialog", { name: "Scoți Teren 2?" });
  await remove.click();
  await fadedIn(ask);
  await ask.getByRole("button", { name: "Scoate terenul" }).click();
  await expect(page.getByText("Teren 2 mai are 21 de rezervări.")).toBeVisible();
  // Which ones, with the way to them (COURTAL-391).
  await expect(page.getByRole("link", { name: /^Joi 17 dec,/ }).first()).toHaveAttribute(
    "href",
    "/?date=2026-12-17",
  );
  await expect(page.getByText(/^Și încă \d+\.$/)).toBeVisible();

  calendar.coming = undefined;
  await remove.first().click();
  await ask.getByRole("button", { name: "Scoate terenul" }).click();
  await expect(page.getByText("Teren 2 nu mai e în calendar")).toBeVisible();
  await expect(page.getByRole("listitem")).toHaveCount(2);
});

test("says so when a change could not be saved, and keeps it", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/settings");
  await page.getByRole("button", { name: "Modifică Teren 1" }).click();
  await field(page, "Preț pe oră, lei").fill("130");
  calendar.refuse = 500;
  await page.getByRole("button", { name: "Gata" }).click();
  await expect(page.getByText("Nu a mers. Încearcă din nou.")).toBeVisible();
  await expect(field(page, "Preț pe oră, lei")).toHaveValue("130");
  calendar.refuse = undefined;
  await page.getByRole("button", { name: "Gata" }).click();
  await expect(row(page, "Teren 1")).toContainText("130 lei pe oră");
});

const tabs = (page: Page) => page.getByRole("navigation", { name: "Setări" });

test("the hours are never cut, also with large text (COURTAL-380)", async ({ page }) => {
  await setUpCalendar(page);
  await page.goto("/settings/hours");
  const closes = page.getByRole("main").getByRole("combobox").nth(1);
  await expect(closes).toHaveValue("23:00");
  const room = await closes.evaluate((field: HTMLSelectElement) => {
    const { paddingLeft, paddingRight, font } = getComputedStyle(field);
    const pen = document.createElement("canvas").getContext("2d")!;
    pen.font = font;
    const inside = field.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
    return inside - pen.measureText("23:00").width;
  });
  expect(room).toBeGreaterThanOrEqual(0);
  await expectLayoutOk(page);
});

test("the venue's hours, with the bookings they leave outside", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.outside = [booking(1, "21:00", "22:00", "Andrei M."), booking(3, "20:00", "21:00", "Vlad T.")];
  await page.goto("/settings");
  await tabs(page).getByRole("link", { name: "Program" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Program" })).toBeVisible();
  await expect(tabs(page).getByRole("link", { name: "Program" })).toHaveAttribute("aria-current", "page");
  const save = page.getByRole("button", { name: "Salvează" });
  await expect(save).toBeDisabled();
  await expectGood(page);
  // Past midnight: nothing moves by itself, and it says how to set it (COURTAL-361).
  await field(page, "La fel în fiecare zi, închide la").selectOption("02:00");
  await expect(field(page, "La fel în fiecare zi, deschide la")).toHaveValue("07:00");
  await expect(page.getByText("Pentru ore de după miezul nopții, închide la 24:00")).toBeVisible();
  await expectGood(page);
  await save.click();
  await expect(field(page, "La fel în fiecare zi, deschide la")).toBeFocused();
  expect(calendar.changes).toEqual([]);
  await field(page, "La fel în fiecare zi, închide la").selectOption("20:00");
  await expect(page.getByText("Pentru ore de după miezul nopții")).toHaveCount(0);
  await save.click();
  await expect(page.getByText("2 rezervări rămân în afara programului")).toBeVisible();
  await expect(page.getByText("Modificările sunt salvate")).toBeVisible();
  await expect(save).toBeDisabled();
  await expectGood(page);
  const { days } = calendar.changes[0].body as { days: { hours: object[] }[] };
  expect(days.map(({ hours }) => hours)).toEqual(Array(7).fill([{ opensAt: "07:00", closesAt: "20:00" }]));

  // The courts have the new hours at once.
  await tabs(page).getByRole("link", { name: "Terenuri" }).click();
  await expect(row(page, "Teren 1")).toContainText("07:00-20:00");
});

test("closing a day, and opening it again", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/settings/hours");
  const close = page.getByRole("button", { name: "Închide ziua" });
  await close.click();
  await expect(page.getByText("Alege o zi.")).toBeVisible();
  await field(page, "Data").fill("2026-12-01");
  await close.click();
  await expect(page.getByText("Ziua aceasta a trecut.")).toBeVisible();

  await field(page, "Data").fill("2026-12-25");
  await field(page, "Motiv").fill("Crăciun");
  await close.click();
  const day = page.getByRole("listitem").filter({ hasText: "Vineri 25 decembrie" });
  await expect(day).toContainText("Toată baza, Crăciun");
  await field(page, "Data").fill("2026-12-24");
  await field(page, "Ce se închide").selectOption({ label: "Teren 2" });
  await close.click();
  // Soonest first, and the reason stayed for the next day.
  await expect(page.getByRole("listitem").first()).toContainText("Joi 24 decembrie");
  await expect(page.getByRole("listitem").first()).toContainText("Teren 2, Crăciun");
  await expectGood(page);

  await page.getByRole("button", { name: "Deschide din nou Vineri 25 decembrie" }).click();
  await expect(day).toHaveCount(0);
  await page.getByRole("status").getByRole("button", { name: "Renunță" }).click();
  await expect(day).toContainText("Toată baza, Crăciun");
  expect(calendar.changes.map(({ call }) => call)).toEqual([
    "POST closed-days",
    "POST closed-days",
    "DELETE closed-1",
    "POST closed-days",
  ]);
});

test("a long closure is one row that unfolds, after the form (COURTAL-351)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.venue.closedDays = ["2026-12-30", "2026-12-31", "2027-01-01"].flatMap((date) =>
    ["court-2", "court-3"].map((courtId) => ({ id: `${date}-${courtId}`, date, courtId, reason: "Iarna" })),
  );
  await page.goto("/settings/hours");
  const closure = page.getByRole("listitem").filter({ hasText: "30 dec 2026 până pe 1 ian 2027" });
  await expect(closure).toContainText("Teren 2, Teren 3, Iarna");
  await expect(page.getByRole("listitem")).toHaveCount(1);
  await closure.getByRole("heading").first().click();
  await expectGood(page);
  await page.getByRole("button", { name: "Deschide din nou Vineri 1 ianuarie, Teren 3" }).click();
  // Teren 2 is still closed that day, so it is a closure of its own.
  await expect(page.getByRole("heading", { name: "30 dec 2026 până pe 31 dec 2026" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Vineri 1 ianuarie" })).toBeVisible();
  expect(calendar.changes.map(({ call }) => call)).toEqual(["DELETE 2027-01-01-court-3"]);
});

test("a season is closed at once, and opened at once (COURTAL-354)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/settings/hours");
  await field(page, "Data").fill("2026-12-30");
  await field(page, "Până pe (opțional)").fill("2026-12-20");
  const close = page.getByRole("button", { name: "Închide zilele" });
  await close.click();
  await expect(page.getByText("Ultima zi vine după prima.")).toBeVisible();
  await expect(page.locator('input[name="until"]')).toBeFocused();
  await field(page, "Până pe (opțional)").fill("2027-04-30");
  await field(page, "Ce se închide").selectOption({ label: "Teren 2" });
  await field(page, "Motiv").fill("Doar vara");
  await expectGood(page);
  await close.click();
  const closure = page.getByRole("listitem").filter({ hasText: "30 dec 2026 până pe 30 apr 2027" });
  await expect(closure).toContainText("Teren 2, Doar vara");
  await expect(field(page, "Data")).toHaveValue("");

  await closure.getByRole("heading").first().click();
  await expectGood(page);
  await page.getByRole("button", { name: "Deschide toate zilele" }).click();
  const question = page.getByRole("alertdialog");
  await expect(question).toContainText("30 dec 2026 până pe 30 apr 2027. Teren 2, Doar vara");
  await question.getByRole("button", { name: "Lasă închis" }).click();
  await expect(question).toHaveCount(0);
  await page.getByRole("button", { name: "Deschide toate zilele" }).click();
  await question.getByRole("button", { name: "Deschide toate zilele" }).click();
  await expect(closure).toHaveCount(0);
  await expect(page.getByText("Zilele sunt din nou deschise")).toBeVisible();
  expect(calendar.changes.map(({ call }) => call)).toEqual(["POST closed-days", "POST reopen"]);
  expect((calendar.changes[1].body as { closedDayIds: string[] }).closedDayIds).toHaveLength(122);
});

test("a court cannot have the name of another one (COURTAL-351)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/settings");
  await page.getByRole("button", { name: "Modifică Teren 1" }).click();
  await field(page, "Nume").fill("teren 2");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Alt teren are deja numele acesta.")).toBeVisible();
  await expect(field(page, "Nume")).toBeFocused();
  expect(calendar.changes).toEqual([]);
  await field(page, "Nume").fill("Teren 9");
  await page.keyboard.press("Enter");
  await expect(row(page, "Teren 9")).toBeVisible();
});

test("one switch opens the venue for WhatsApp, and one for the app", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.venue.whatsapp = { enabled: false, link: "https://wa.me/40700000000?text=Rezervare%20demo" };
  calendar.venue.listed = false;
  await page.goto("/settings/players");
  await expect(page.getByText("trece în calendar rezervările pe care le ai deja")).toBeVisible();
  await expect(page.getByText("Baza ta nu e încă în lista Courtal")).toBeVisible();
  const whatsapp = page.getByRole("switch", { name: "Rezervări pe WhatsApp" });
  await expect(whatsapp).not.toBeChecked();
  await expectGood(page);
  await whatsapp.click();
  await expect(whatsapp).toBeChecked();
  await expect(page.getByRole("link", { name: /wa\.me/ })).toBeVisible();
  await page.getByRole("switch", { name: "Rezervări în aplicația Courtal" }).click();
  await expect(page.getByText("trece în calendar rezervările pe care le ai deja")).toHaveCount(0);
  await expectGood(page);
  expect(calendar.changes).toEqual([
    { call: "PUT whatsapp", body: { enabled: true } },
    { call: "PUT app-bookings", body: { enabled: true } },
  ]);

  // A switch that could not be saved goes back.
  calendar.refuse = 500;
  await whatsapp.click();
  await expect(page.getByText("Nu a mers. Încearcă din nou.")).toBeVisible();
  await expect(whatsapp).toBeChecked();
});

test("the club writes what players ask about", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/settings/players");
  const about = field(page, "Ce întreabă jucătorii");
  await expect(about).toHaveAccessibleDescription(/^Asistentul de pe WhatsApp răspunde/);
  await about.fill("Parcare gratuită. ");
  const save = page.getByRole("button", { name: "Salvează" });
  await save.click();
  await expect(page.getByText("Modificările sunt salvate")).toBeVisible();
  await expect(about).toHaveValue("Parcare gratuită.");
  await expect(save).toBeDisabled();
  await expectGood(page);
  expect(calendar.changes).toEqual([{ call: "PUT about", body: { about: "Parcare gratuită. " } }]);
});

test("the rules start with usual values, and can change", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/settings/players");
  const rules = page.getByText("60, 90, 120 min, cu cel mult 14 zile înainte");
  await expect(rules).toBeVisible();
  await rules.click();
  await page.getByRole("checkbox", { name: "90 min" }).uncheck();
  await page.getByRole("radio", { name: "60 min" }).click();
  await field(page, "Cu cât timp înainte").selectOption({ label: "30 de zile" });
  await field(page, "Jucătorii pot anula până la").selectOption({ label: "12 ore înainte" });
  await expectGood(page);
  // The first one saves what players ask about.
  await page.getByRole("button", { name: "Salvează" }).last().click();
  await expect(page.getByText("60, 120 min, cu cel mult 30 de zile înainte")).toBeVisible();
  expect(calendar.changes).toEqual([
    {
      call: "PUT booking-rules",
      body: {
        slotStepMinutes: 60,
        lengthsMinutes: [60, 120],
        minNoticeMinutes: 60,
        maxDaysAhead: 30,
        cancelNoticeMinutes: 720,
      },
    },
  ]);
});

test("prices by hour are added, changed, put in order and removed", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/settings/prices");
  await expect(page.getByRole("heading", { level: 1, name: "Prețuri" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Prețuri" })).toHaveAttribute("aria-current", "page");
  await expectGood(page);

  // Nothing typed yet: it says what is missing, at the field.
  await page.getByRole("button", { name: "Adaugă un preț" }).click();
  await expect(field(page, "Preț pe oră, lei")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Scrie prețul ca număr întreg.")).toBeVisible();
  expect(calendar.changes).toEqual([]);
  await expectGood(page);

  await page.keyboard.type("150");
  await field(page, "Cu abonament, lei").fill("130");
  await field(page, "De la ora").selectOption("16:00");
  await field(page, "Până la ora").selectOption("02:00");
  await expect(field(page, "De la ora")).toHaveValue("16:00");
  await page.getByRole("button", { name: "Gata" }).click();
  await expect(page.getByText("Pentru ore de după miezul nopții, încheie prețul la 24:00")).toBeVisible();
  await expect(field(page, "Până la ora")).toBeFocused();
  expect(calendar.changes).toEqual([]);
  await expectGood(page);
  await field(page, "Până la ora").selectOption("23:00");
  await field(page, "Din ziua").fill("2027-05-01");
  await field(page, "Până în ziua").fill("2027-10-31");
  await page.getByRole("checkbox", { name: "Sâmbătă" }).uncheck();
  await page.getByRole("checkbox", { name: "Duminică" }).uncheck();
  await page.getByRole("button", { name: "Gata" }).click();

  const price = page.getByRole("listitem").filter({ hasText: "150 lei pe oră" });
  await expect(price).toContainText("130 lei cu abonament");
  await expect(price).toContainText("Luni-Vineri, 16:00-23:00");
  await expect(price).toContainText("1 mai 2027 - 31 oct 2027");
  await expect(price).toContainText("Toate terenurile");
  await expect(price.getByRole("button")).toBeFocused();
  expect(calendar.venue.prices.prices).toEqual([
    {
      courtIds: [],
      weekdays: ["mon", "tue", "wed", "thu", "fri"],
      fromTime: "16:00",
      toTime: "23:00",
      firstDay: "2027-05-01",
      lastDay: "2027-10-31",
      perHourRon: 150,
      memberPerHourRon: 130,
    },
  ]);
  await expectGood(page);

  // A second one, only for a court, goes on top. Then it moves under the first.
  await page.getByRole("button", { name: "Adaugă un preț" }).click();
  await page.keyboard.type("90");
  await page.getByRole("radio", { name: "Doar unele" }).click();
  await page.getByRole("button", { name: "Gata" }).click();
  await expect(page.getByText("Alege cel puțin un teren.")).toBeVisible();
  await page.getByRole("checkbox", { name: "Teren 2" }).check();
  await page.getByRole("button", { name: "Gata" }).click();
  await expect(page.getByText("Dacă două se suprapun, contează cel de mai sus.")).toBeVisible();
  const rows = page.getByRole("main").getByRole("listitem");
  await expect(rows.first()).toContainText("90 lei pe oră");
  await rows.first().getByRole("button").click();
  await page.getByRole("button", { name: "Mută mai jos" }).click();
  await expect(rows.first()).toContainText("150 lei pe oră");
  await page.keyboard.press("Escape");
  await expect(rows.nth(1)).toContainText("Teren 2");

  // Removed, and back.
  await rows.nth(1).getByRole("button").click();
  await page.getByRole("button", { name: "Scoate prețul" }).click();
  await expect(rows).toHaveCount(1);
  await page.getByRole("button", { name: "Renunță" }).click();
  await expect(rows).toHaveCount(2);
  expect(calendar.venue.prices.prices).toHaveLength(2);
});

test("an extra is added, and a failed save keeps what was typed", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/settings/prices");
  await page.getByRole("button", { name: "Adaugă un supliment" }).click();
  await page.keyboard.type("10");
  await field(page, "De la ora").selectOption("20:00");
  calendar.refuse = 500;
  await page.getByRole("button", { name: "Gata" }).click();
  await expect(page.getByText("Nu a mers. Încearcă din nou.")).toBeVisible();
  await expect(field(page, "Se adaugă pe oră, lei")).toHaveValue("10");
  calendar.refuse = undefined;
  await page.getByRole("button", { name: "Gata" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "+10 lei pe oră" })).toContainText(
    "În fiecare zi, 20:00-23:00",
  );
  expect(calendar.venue.prices.extras).toEqual([
    {
      courtIds: [],
      weekdays: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
      fromTime: "20:00",
      toTime: "23:00",
      firstDay: null,
      lastDay: null,
      perHourRon: 10,
    },
  ]);
});

const price = (perHourRon: number, fromTime: string) => ({
  courtIds: [],
  weekdays: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as "mon"[],
  fromTime,
  toTime: "23:00",
  firstDay: null,
  lastDay: null,
  perHourRon,
  memberPerHourRon: null,
});

test("a price a colleague added meanwhile is not lost (COURTAL-357)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.venue.prices = { version: "v0", prices: [price(150, "16:00")], extras: [] };
  await page.goto("/settings/prices");
  const rows = page.getByRole("main").getByRole("listitem");
  await rows.first().getByRole("button").click();
  await field(page, "Preț pe oră, lei").fill("160");
  calendar.venue.prices = {
    version: "v9",
    prices: [price(90, "07:00"), ...calendar.venue.prices.prices],
    extras: [],
  };
  await page.getByRole("button", { name: "Gata" }).click();
  await expect(
    page.getByText(
      "Altcineva a schimbat prețurile între timp. Acum vezi lista nouă. Salvează din nou ce ai scris.",
    ),
  ).toBeVisible();
  await expect(rows.first()).toContainText("90 lei pe oră");
  await expect(field(page, "Preț pe oră, lei")).toHaveValue("160");
  await expectGood(page);
  await page.getByRole("button", { name: "Gata" }).click();
  await expect(rows.nth(1)).toContainText("160 lei pe oră");
  expect(calendar.venue.prices.prices.map(({ perHourRon }) => perHourRon)).toEqual([90, 160]);
});

test("another price opens with its own values", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.venue.prices = {
    version: "v0",
    prices: [price(150, "16:00"), price(90, "07:00")],
    extras: [],
  };
  await page.goto("/settings/prices");
  await page.getByRole("button", { name: /^Modifică.*150 lei/ }).click();
  await expect(field(page, "Preț pe oră, lei")).toHaveValue("150");
  await page.getByRole("button", { name: /^Modifică.*90 lei/ }).click();
  await expect(field(page, "Preț pe oră, lei")).toHaveValue("90");
});

const MEANWHILE =
  "Altcineva a salvat aici între timp. Ce ai scris a rămas, iar restul e varianta nouă. Verifică și salvează din nou.";

test("a colleague's change to a court is not undone (COURTAL-376)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  const { venue } = calendar;
  venue.courts = venue.courts.map((court) => ({ ...court, version: "a" }));
  await page.goto("/settings");
  const [first] = venue.courts;
  await page.getByRole("button", { name: `Modifică ${first.name}` }).click();
  await page.locator('input[name="name"]').fill("Terenul mare");
  venue.courts = venue.courts.map((court) =>
    court.id === first.id ? { ...court, pricePerHourRon: 175, version: "b" } : court,
  );
  await page.getByRole("button", { name: "Gata" }).click();
  await expect(page.getByText(MEANWHILE)).toBeVisible();
  await expect(page.locator('input[name="name"]')).toHaveValue("Terenul mare");
  await expect(page.locator('input[name="price"]')).toHaveValue("175");
  await expectGood(page);
  await page.getByRole("button", { name: "Gata" }).click();
  await expect(page.getByText("Modificările sunt salvate")).toBeVisible();
  expect(calendar.venue.courts[0]).toMatchObject({ name: "Terenul mare", pricePerHourRon: 175 });
});

test("a court a colleague removed meanwhile leaves the list, and says so", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/settings");
  const [first, ...rest] = calendar.venue.courts;
  await page.getByRole("button", { name: `Modifică ${first.name}` }).click();
  await page.locator('input[name="name"]').fill("Terenul mare");
  calendar.venue.courts = rest;
  await page.getByRole("button", { name: "Gata" }).click();
  await expect(page.getByText(`Altcineva a scos „${first.name}” între timp.`)).toBeVisible();
  await expect(page.locator('input[name="name"]')).toHaveCount(0);
});

test("a colleague's change to the hours and the rules is not undone (COURTAL-376)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  const { venue } = calendar;
  venue.openingHours = { ...venue.openingHours, version: "a" };
  venue.bookingRules = { ...venue.bookingRules, version: "a" };
  await page.goto("/settings/hours");
  await page.getByText("Pe zile", { exact: true }).click();
  const opens = (day: string) => field(page, `${day}, deschide la`);
  await opens("Luni").selectOption("09:00");
  venue.openingHours = {
    version: "b",
    days: venue.openingHours.days.map((day) =>
      day.weekday === "tue" ? { ...day, hours: [{ opensAt: "10:00", closesAt: "20:00" }] } : day,
    ),
  };
  await page.getByRole("button", { name: "Salvează" }).click();
  await expect(page.getByText(MEANWHILE)).toBeVisible();
  await expect(opens("Luni")).toHaveValue("09:00");
  await expect(opens("Marți")).toHaveValue("10:00");
  await expectGood(page);
  await page.getByRole("button", { name: "Salvează" }).click();
  await expect(page.getByText("Modificările sunt salvate")).toBeVisible();
  expect(calendar.venue.openingHours.days.slice(0, 2).map(({ hours }) => hours[0].opensAt)).toEqual([
    "09:00",
    "10:00",
  ]);

  await page.goto("/settings/players");
  await page.getByText("60, 90, 120 min, cu cel mult 14 zile înainte").click();
  await field(page, "Cu cât timp înainte").selectOption({ label: "30 de zile" });
  venue.bookingRules = { ...venue.bookingRules, slotStepMinutes: 60, version: "b" };
  // The first one saves what players ask about.
  await page.getByRole("button", { name: "Salvează" }).last().click();
  await expect(page.getByText(MEANWHILE)).toBeVisible();
  await expect(page.getByRole("radio", { name: "60 min" })).toBeChecked();
  await page.getByRole("button", { name: "Salvează" }).last().click();
  await expect(page.getByText("60, 90, 120 min, cu cel mult 30 de zile înainte")).toBeVisible();
  expect(calendar.venue.bookingRules).toMatchObject({ slotStepMinutes: 60, maxDaysAhead: 30 });
});
