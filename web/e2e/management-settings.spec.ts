import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { booking, fadedIn, setUpCalendar } from "./calendar-fixtures";
import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * The courts in the calendar's Settings (designs 9 to 11, COURTAL-241). The backend is a stand-in that keeps what is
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

  await page.getByRole("navigation").getByRole("link", { name: "Rezervări" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Central" })).toBeVisible();
});

test("taking back a court that was just added", async ({ page }) => {
  await setUpCalendar(page);
  await page.goto("/settings");
  await page.getByRole("button", { name: "Adaugă teren" }).click();
  await page.getByRole("status").getByRole("button", { name: "Renunță" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(3);
  await expect(field(page, "Nume")).toHaveCount(0);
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
