import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { booking, setUpCalendar, tile } from "./calendar-fixtures";
import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

// Finding a booking by name or phone (COURTAL-240), at computer sizes like the rest of the calendar.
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

const field = (page: Page) => page.getByRole("combobox", { name: "Caută o rezervare după nume sau telefon" });
const results = (page: Page) => page.getByRole("listbox", { name: "Rezervări găsite" }).getByRole("option");
const card = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });

/** Fam. Mureșan again, the evening after the design's day. */
const TOMORROW = booking(2, "19:00", "20:00", "Fam. Mureșan", {
  id: "b-tomorrow",
  customerPhone: "+40700000177",
  startsAt: "2026-12-18T17:00:00Z",
  endsAt: "2026-12-18T18:00:00Z",
  paid: false,
  paidWith: null,
  ownPrice: false,
});

async function setUp(page: Page) {
  const calendar = await setUpCalendar(page);
  calendar.elsewhere = [TOMORROW];
  // Every address the page asks for: what is typed must never be in one.
  const addresses: string[] = [];
  page.on("request", (request) => addresses.push(decodeURIComponent(request.url())));
  await page.goto("/");
  await expect(tile(page, "Iarina")).toBeVisible();
  return { calendar, addresses };
}

test("finds a booking by a part of the name and opens its day with its card", async ({ page }) => {
  const { calendar, addresses } = await setUp(page);
  await expect(field(page)).toHaveAttribute("placeholder", "Caută un nume");
  await field(page).fill("muresan");
  await expect(results(page)).toHaveText([
    /^Fam\. Mureșan\s*Joi, 17 dec, 17:00-19:00, Teren 3$/,
    /^Fam\. Mureșan\s*Vineri, 18 dec, 19:00-20:00, Teren 2$/,
  ]);
  // Only the list: it covers the calendar under it, as a list that opens does.
  await expectLayoutOk(page, { within: '[role="search"]' });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await results(page).nth(1).click();
  await expect(page.getByRole("heading", { level: 1, name: "Vineri, 18 dec" })).toBeVisible();
  await expect(page).toHaveURL(/\?date=2026-12-18$/);
  const open = card(page, "Fam. Mureșan");
  await expect(open).toContainText("0700 000 177");
  await expect(open).toContainText("19:00-20:00");
  await expect(results(page)).toHaveCount(0);
  await expect(field(page)).toHaveValue("");

  // Closing the card leaves the keyboard on the booking.
  await page.keyboard.press("Escape");
  await expect(open).toHaveCount(0);
  await expect(tile(page, "Fam. Mureșan")).toBeFocused();

  expect(calendar.searched.at(-1)).toBe("muresan");
  expect(addresses.filter((address) => address.includes("muresan"))).toEqual([]);
});

test("says when there are more than it shows (COURTAL-352)", async ({ page }) => {
  const { calendar } = await setUp(page);
  calendar.elsewhere = Array.from({ length: 11 }, (_, i) => ({
    ...TOMORROW,
    id: `b-${i}`,
    customerName: `Ion ${i}`,
  }));
  await field(page).fill("ion ");
  await page.clock.runFor(500);
  await expect(results(page)).toHaveCount(10);
  await page.getByRole("button", { name: "Arată mai multe" }).click();
  await page.clock.runFor(100);
  // And the one on the day shown.
  await expect(results(page)).toHaveCount(12);
  await expect(page.getByRole("button", { name: "Arată mai multe" })).toHaveCount(0);
  await expect(field(page)).toBeFocused();
  await field(page).fill("ion 10");
  await page.clock.runFor(500);
  await expect(results(page)).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Arată mai multe" })).toHaveCount(0);

  // The arrows go past the last one shown (COURTAL-391).
  await field(page).fill("io");
  await page.clock.runFor(500);
  await expect(results(page)).toHaveCount(10);
  for (let i = 0; i < 11; i += 1) await page.keyboard.press("ArrowDown");
  await page.clock.runFor(100);
  await expect(results(page).nth(10)).toHaveAttribute("aria-selected", "true");
});

test("finds a booking by phone with the keyboard, on the day shown", async ({ page }) => {
  const { calendar, addresses } = await setUp(page);
  await field(page).focus();
  // One letter is not searched for.
  await page.keyboard.type("0");
  await page.clock.runFor(500);
  expect(calendar.searched).toEqual([]);
  await page.keyboard.type("700 000 124");
  await page.clock.runFor(500);
  await expect(results(page)).toHaveText([/^Ionescu D\.\s*Joi, 17 dec, 19:00-20:30, Teren 2$/]);

  // Escape puts the list away, and the arrows need it: the next letter brings it back.
  await page.keyboard.press("Escape");
  await expect(results(page)).toHaveCount(0);
  await page.keyboard.press("Backspace");
  await page.keyboard.type("4");
  await page.clock.runFor(500);
  await expect(results(page)).toHaveCount(1);
  await page.keyboard.press("ArrowDown");
  await expect(results(page).first()).toHaveAttribute("aria-selected", "true");
  // The same answer arriving again keeps the row that is marked.
  await page.keyboard.press("Backspace");
  await page.keyboard.type("4");
  await page.keyboard.press("ArrowDown");
  await page.clock.runFor(500);
  await expect.poll(() => calendar.searched.length).toBeGreaterThan(2);
  await expect(results(page).first()).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(card(page, "Ionescu D.")).toContainText("180 lei");
  await expect(page).not.toHaveURL(/date=/);
  expect(addresses.filter((address) => address.includes("124"))).toEqual([]);
});

test("says when nobody has the name, and when the search did not work", async ({ page }) => {
  const { calendar } = await setUp(page);
  await field(page).fill("Georgescu");
  await page.clock.runFor(500);
  await expect(page.getByText("Nicio rezervare cu acest nume sau număr.")).toBeVisible();
  await expect(results(page)).toHaveCount(0);
  await expectLayoutOk(page, { within: '[role="search"]' });

  calendar.down = true;
  await field(page).fill("Iarina");
  await page.clock.runFor(500);
  await expect(page.getByRole("search").getByText("Nu a mers. Încearcă din nou.")).toBeVisible();

  // A click elsewhere puts the answer away.
  await page.getByRole("heading", { level: 1 }).click();
  await expect(page.getByRole("search").getByText("Nu a mers. Încearcă din nou.")).toHaveCount(0);
});

test("finds a cancelled booking, and shows it with its number (COURTAL-405)", async ({ page }) => {
  const { calendar } = await setUp(page);
  calendar.schedule.cancelled = [
    booking(2, "15:00", "16:00", "Pop Anca", { status: "cancelled", customerPhone: "+40700000188" }),
  ];
  await page.reload();
  await expect(tile(page, "Iarina")).toBeVisible();
  await field(page).fill("pop anca");
  await expect(results(page)).toHaveText([/15:00-16:00, Teren 2\. Anulată$/]);
  await results(page).first().click();
  await expect(page.getByRole("link", { name: "0700 000 188" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Adu înapoi rezervarea: Pop Anca" })).toBeVisible();
});
