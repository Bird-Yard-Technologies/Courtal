import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { setUpCalendar, spotAt } from "./calendar-fixtures";
import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/* The members ("abonamente") in the calendar (COURTAL-299), with a stand-in for the backend. Today is 17 December. */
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

const MEMBERS = [
  { id: "m-1", name: "Ionescu D.", phone: "+40700000124", firstDay: "2026-11-01", lastDay: "2027-04-30" },
  { id: "m-2", name: "Ștefan M.", phone: "+40700000125", firstDay: "2026-06-01", lastDay: "2026-12-20" },
  { id: "m-3", name: "Radu P.", phone: "+40700000127", firstDay: "2026-01-01", lastDay: "2026-12-16" },
];

const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });
const panel = (page: Page) => page.locator('section[role="dialog"]');

async function start(page: Page, members = MEMBERS) {
  const calendar = await setUpCalendar(page);
  calendar.members = structuredClone(members);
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
  return calendar;
}

async function expectGood(page: Page) {
  await expectLayoutOk(page);
  expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id)).toEqual([]);
}

test("the list, who ends soon, and searching", async ({ page }) => {
  await start(page);
  await page.goto("/");
  await page.getByRole("navigation").getByRole("link", { name: "Abonamente" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Abonamente" })).toBeVisible();
  const rows = page.getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText("0700 000 124");
  await expect(rows.first()).toContainText("1 nov 2026 - 30 apr 2027");
  await expect(rows.first()).toContainText("Activ");
  await expectGood(page);

  await page.getByRole("radio", { name: "Expiră curând (1)" }).click();
  await expect(rows).toHaveText(/Ștefan M..*Mai are 3 zile/);
  await page.getByRole("radio", { name: "Toate (3)" }).click();
  await field(page, "Caută un nume sau un telefon").fill("stefan");
  await expect(rows).toHaveCount(1);
  await field(page, "Caută un nume sau un telefon").fill("0700 000 127");
  await expect(rows).toHaveText(/Radu P..*Expirat/);
  await field(page, "Caută un nume sau un telefon").fill("nimeni");
  await expect(page.getByText("Niciun abonament nu se potrivește.")).toBeVisible();
});

test("adding a member, then booking for them at their price", async ({ page }) => {
  const calendar = await start(page, []);
  await page.goto("/members");
  await expect(page.getByText("Niciun abonament încă.")).toBeVisible();
  await page.getByRole("button", { name: "Adaugă abonament" }).click();
  await expect(field(page, "Nume")).toBeFocused();
  const save = panel(page).getByRole("button", { name: "Salvează" });
  await save.click();
  await expect(page.getByText("Scrie numele clientului.")).toBeVisible();
  await field(page, "Nume").fill("Maria P.");
  await save.click();
  await expect(page.getByText("După el e recunoscut clientul.")).toBeVisible();
  await field(page, "Telefon").fill("0700 000 150");
  await expect(field(page, "Prima zi")).toHaveValue("2026-12-17");
  await page.getByRole("button", { name: "3 luni" }).click();
  await expect(field(page, "Ultima zi")).toHaveValue("2027-03-16");
  await expectGood(page);
  await field(page, "Telefon").press("Enter");
  await expect(page.getByText("Abonamentul e adăugat")).toBeVisible();
  await expect(page.getByRole("listitem")).toContainText("Maria P.");
  expect(calendar.changes).toEqual([
    {
      call: "POST members",
      body: { name: "Maria P.", phone: "0700 000 150", firstDay: "2026-12-17", lastDay: "2027-03-16" },
    },
  ]);

  await page.getByRole("link", { name: "Rezervări", exact: true }).click();
  await expect(page.getByRole("region")).not.toHaveAttribute("aria-busy", "true");
  const spot = await spotAt(page, 1, "15:15");
  await page.mouse.click(spot.x, spot.y);
  await expect(panel(page).getByText("Plata, 150 lei", { exact: true })).toBeVisible();
  await field(page, "Nume").fill("mar");
  await panel(page).getByRole("group", { name: "Abonamente" }).getByRole("button").click();
  await expect(field(page, "Telefon")).toHaveValue("0700 000 150");
  await expect(panel(page).getByText("Are abonament până pe 16 mar 2027.")).toBeVisible();
  await expect(panel(page).getByText("Plata, 130 lei, preț cu abonament")).toBeVisible();
  await expect(panel(page).getByRole("group", { name: "Abonamente" })).toHaveCount(0);
});

test("a membership that has ended says so, and can be renewed", async ({ page }) => {
  const calendar = await start(page);
  await page.goto("/");
  await expect(page.getByRole("region")).not.toHaveAttribute("aria-busy", "true");
  const spot = await spotAt(page, 1, "15:15");
  await page.mouse.click(spot.x, spot.y);
  await field(page, "Telefon").fill("0700 000 127");
  await expect(panel(page).getByText("Abonamentul a expirat pe 16 dec 2026.")).toBeVisible();
  await expect(panel(page).getByText("Plata, 150 lei", { exact: true })).toBeVisible();

  await page.goto("/members");
  await page.getByRole("button", { name: /Radu P./ }).click();
  await expect(panel(page).getByRole("button", { name: "Încheie azi" })).toHaveCount(0);
  // Renewed from today, not from its old first day (COURTAL-359).
  await page.getByRole("button", { name: "3 luni" }).click();
  await expect(field(page, "Prima zi")).toHaveValue("2026-12-17");
  await expect(field(page, "Ultima zi")).toHaveValue("2027-03-16");
  await field(page, "Ultima zi").fill("2026-12-01");
  await panel(page).getByRole("button", { name: "Salvează" }).click();
  await expect(page.getByText("Ultima zi e înaintea primei.")).toBeVisible();
  await page.getByRole("button", { name: "12 luni" }).click();
  await panel(page).getByRole("button", { name: "Salvează" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Radu P." })).toContainText("Activ");
  expect(calendar.members.find(({ id }) => id === "m-3")?.lastDay).toBe("2027-12-16");
});

test("renewing early adds the months after the last day (COURTAL-378)", async ({ page }) => {
  const calendar = await start(page);
  await page.goto("/members");
  await page.getByRole("button", { name: /Ștefan M./ }).click();
  await expect(panel(page).getByText("Lunile se adaugă după 20 dec 2026, ultima zi de acum.")).toBeVisible();
  await page.getByRole("button", { name: "o lună" }).click();
  await expect(field(page, "Prima zi")).toHaveValue("2026-06-01");
  await expect(field(page, "Ultima zi")).toHaveValue("2027-01-20");
  await expectLayoutOk(page, { within: '[role="dialog"]' });
  await panel(page).getByRole("button", { name: "Salvează" }).click();
  await expect(panel(page)).toHaveCount(0);
  expect(calendar.members.find(({ id }) => id === "m-2")?.lastDay).toBe("2027-01-20");
});

test("ending a membership today, and deleting one", async ({ page }) => {
  const calendar = await start(page);
  await page.goto("/members");
  await page.getByRole("button", { name: /Ionescu D./ }).click();
  await panel(page).getByRole("button", { name: "Încheie azi" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Ionescu D." })).toContainText("Expiră azi");

  await page.getByRole("button", { name: /Radu P./ }).click();
  await panel(page).getByRole("button", { name: "Șterge" }).click();
  const ask = page.getByRole("alertdialog", { name: "Ștergi Radu P.?" });
  await ask.getByRole("button", { name: "Șterge" }).click();
  await expect(page.getByText("Abonamentul e șters")).toBeVisible();
  await expect(page.getByRole("listitem")).toHaveCount(2);
  expect(calendar.changes.map(({ call }) => call)).toEqual(["PUT m-1", "DELETE m-3"]);
});

test("the same number twice, something unsaved, and no answer", async ({ page }) => {
  const calendar = await start(page);
  await page.goto("/members");
  await page.getByRole("button", { name: "Adaugă abonament" }).click();
  await field(page, "Nume").fill("Alt Ionescu");
  await field(page, "Telefon").fill("0700000124");
  await panel(page).getByRole("button", { name: "Salvează" }).click();
  await expect(page.getByText("Cineva cu acest număr are deja abonament.")).toBeVisible();
  await page.keyboard.press("Escape");
  await page
    .getByRole("alertdialog", { name: "Renunți la ce ai completat?" })
    .getByRole("button", { name: "Renunță" })
    .click();
  await expect(panel(page)).toHaveCount(0);

  calendar.down = true;
  await page.reload();
  await expect(page.getByText("Abonamentele nu au putut fi încărcate.")).toBeVisible();
  calendar.down = false;
  await page.getByRole("button", { name: "Încearcă din nou" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(3);
});

test("a colleague's renewal is not undone, and a member they deleted can be added again (COURTAL-376)", async ({
  page,
}) => {
  const calendar = await start(
    page,
    MEMBERS.map((member) => ({ ...member, version: "a" })),
  );
  await page.goto("/members");
  await page.getByRole("button", { name: /^Ionescu D\./ }).click();
  await field(page, "Nume").fill("Ionescu Dan");
  calendar.members = calendar.members.map((member) =>
    member.id === "m-1" ? { ...member, lastDay: "2027-10-31", version: "b" } : member,
  );
  await panel(page).getByRole("button", { name: "Salvează" }).click();
  await expect(panel(page).getByText(/^Altcineva a salvat aici între timp\./)).toBeVisible();
  await expect(field(page, "Nume")).toHaveValue("Ionescu Dan");
  await expect(panel(page).locator('input[name="lastDay"]')).toHaveValue("2027-10-31");
  await expectGood(page);

  calendar.members = calendar.members.filter(({ id }) => id !== "m-1");
  await panel(page).getByRole("button", { name: "Salvează" }).click();
  await expect(panel(page).getByText(/^Altcineva a șters abonatul între timp\./)).toBeVisible();
  await panel(page).getByRole("button", { name: "Salvează" }).click();
  await expect(panel(page)).toHaveCount(0);
  expect(calendar.members.at(-1)).toMatchObject({ name: "Ionescu Dan", lastDay: "2027-10-31" });
});

test("a renewal offers the new price for the bookings already made (COURTAL-408)", async ({ page }) => {
  const calendar = await start(page);
  calendar.oldPrices = { bookings: 3, nowRon: 450, newRon: 390 };
  await page.goto("/members");
  await page.getByRole("button", { name: /Radu P./ }).click();
  await page.getByRole("button", { name: "12 luni" }).click();
  await panel(page).getByRole("button", { name: "Salvează" }).click();
  const ask = page.getByRole("alertdialog", { name: "Schimbi prețul rezervărilor deja făcute?" });
  await expect(ask).toContainText(
    "Radu P. are 3 rezervări neplătite la prețul vechi, în total 450 lei. Cu abonamentul de acum, costă 390 lei.",
  );
  await expectLayoutOk(page, { within: "dialog[open]" });
  await ask.getByRole("button", { name: "Schimbă prețul" }).click();
  await expect(page.getByText("Rezervările au prețul nou")).toBeVisible();
  expect(calendar.changes.at(-1)).toEqual({
    call: "POST member-prices",
    body: { phones: ["+40700000127"], change: true },
  });
});
