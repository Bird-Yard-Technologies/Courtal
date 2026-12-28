import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { booking, fadedIn, setUpCalendar, spotAt, tile, TODAY } from "./calendar-fixtures";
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
  // With text at 200% a computer gets the narrow layout, which calendar-phone.spec.ts looks at.
  const projects = ["android-large", "desktop", "iphone-kit-size"];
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
  await expect(
    tile(page, "Ionescu D., 180 lei de încasat, rezervat de jucător, 19:00-20:30, Teren 2"),
  ).toBeVisible();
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

  await open.getByRole("button", { name: "Încasat numerar" }).click();
  await expect(open.getByText("Plătit, numerar")).toBeVisible();
  await expect(open.getByRole("button", { name: "Încasat numerar" })).toHaveCount(0);
  await expect(tile(page, "Ionescu D., Plătit")).toBeVisible();
  expect(calendar.changes).toEqual([{ call: "PATCH b-2-19:00", body: { version: 1, paidWith: "cash" } }]);
});

test("cancelling asks first, and says when the player gets a message", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");

  // Added by hand: nobody gets a message, which the question says (COURTAL-432).
  await tile(page, "Iarina").click();
  await card(page, "Iarina").getByRole("button", { name: "Anulează" }).click();
  await expect(question(page)).toContainText(
    "Iarina, joi, 17 decembrie, 19:00-20:00, Teren 1. Terenul devine liber.",
  );
  await expect(question(page)).toContainText("Clientul nu primește niciun mesaj de la Courtal.");
  await question(page).getByRole("button", { name: "Păstreaz-o" }).click();
  await expect(question(page)).toHaveCount(0);
  await expect(card(page, "Iarina")).toBeVisible();
  expect(calendar.changes).toEqual([]);

  // Booked through WhatsApp.
  await tile(page, "Ionescu D.").focus();
  await page.keyboard.press("Enter");
  await card(page, "Ionescu D.").getByRole("button", { name: "Anulează" }).click();
  await expect(question(page)).toContainText("jucătorul primește un mesaj pe WhatsApp");
  await fadedIn(question(page));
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
  await press("Încasat numerar");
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
  await open.getByRole("button", { name: "Încasat numerar" }).click();
  await expect(open.getByRole("alert")).toHaveText("Nu a mers. Încearcă din nou.");

  calendar.refuse = 409;
  calendar.schedule.bookings = calendar.schedule.bookings.map((one) =>
    one.customerName === "Ionescu D." ? { ...one, paid: true, version: 2 } : one,
  );
  await open.getByRole("button", { name: "Încasat numerar" }).click();
  await expect(open.getByRole("alert")).toContainText("Altcineva a schimbat-o între timp.");
  await expect(open.getByText("Plătit")).toBeVisible();
});

test("a booking a colleague cancelled does not go without a word (COURTAL-350)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  await tile(page, "Ionescu D.").click();
  calendar.schedule.bookings = calendar.schedule.bookings.filter((one) => one.customerName !== "Ionescu D.");
  await card(page, "Ionescu D.").getByRole("button", { name: "Încasat numerar" }).click();
  const status = page.getByRole("status");
  await expect(
    status.getByText("Rezervarea nu mai e aici. A fost anulată sau mutată. Ce ai schimbat nu s-a salvat."),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Also when nothing was pressed: the calendar asks again by itself.
  await tile(page, "Iarina").click();
  await expect(card(page, "Iarina")).toBeVisible();
  calendar.schedule.bookings = calendar.schedule.bookings.filter((one) => one.customerName !== "Iarina");
  await page.clock.runFor(31_000);
  await expect(
    status.getByText("Rezervarea nu mai e aici. A fost anulată sau mutată.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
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

test("a long reason, a long date and the open panel move nothing (COURTAL-329)", async ({ page }) => {
  const calendar = await setUpCalendar(page, 5);
  calendar.closed = "Închis pentru refacerea suprafeței de joc și înlocuirea nocturnei, până la sărbători";
  const sizes = () =>
    page.evaluate(() => {
      const region = document.querySelector<HTMLElement>("[role='region']")!;
      const title = document.querySelector<HTMLElement>("h1")!;
      return {
        // From the top of the calendar to its grid: the bar.
        bar: Math.round(region.getBoundingClientRect().top),
        cutTitle: title.scrollWidth > title.clientWidth,
        columns: [...document.querySelectorAll<HTMLElement>("[class*='column']")].map((column) =>
          Math.round(column.getBoundingClientRect().width),
        ),
      };
    });

  for (const width of [1024, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    // Wednesday has the longest name.
    for (const [address, least] of [
      ["/?date=2026-12-23", 144],
      ["/?date=2026-12-23&view=week", 120],
    ] as const) {
      await page.goto(address);
      await expect(page.getByText(calendar.closed).first()).toBeVisible();
      const before = await sizes();
      expect(before.bar).toBeLessThanOrEqual(76);
      expect(before.cutTitle).toBe(false);
      // All the same, as wide as the room allows and never wider for a text.
      const wide = Math.max(least, ...before.columns);
      expect(Math.max(...before.columns) - Math.min(...before.columns)).toBeLessThanOrEqual(1);
      expect(wide).toBeLessThanOrEqual(width / 5);
      await expectLayoutOk(page);

      const column = address.includes("week") ? 1 : 3;
      if (address.includes("week")) {
        await page.goto(`${address}&court=court-3`);
        await expect(page.getByRole("region")).toHaveAccessibleName(/^Teren 3/);
        // A click does nothing until the bookings are here.
        await expect(page.getByRole("region")).not.toHaveAttribute("aria-busy", "true");
      }
      const spot = await spotAt(page, column, "15:15");
      await page.mouse.click(spot.x, spot.y);
      await expect(page.getByRole("dialog")).toBeVisible();
      const after = await sizes();
      expect(after.bar).toBe(before.bar);
      expect(after.cutTitle).toBe(false);
      await expectLayoutOk(page);
      await page.keyboard.press("Escape");
    }
  }
});

test("the message after saving lies on no booking (COURTAL-329)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.schedule.bookings.push(booking(1, "22:00", "23:00", "Ultima", { paid: false }));
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.goto("/");
  await tile(page, "Ultima").click();
  await page.getByRole("dialog", { name: "Ultima" }).getByRole("button", { name: "Anulează" }).click();
  await question(page).getByRole("button", { name: "Anulează" }).click();
  const message = page.getByRole("status").getByText("Rezervarea a fost anulată");
  await expect(message).toBeVisible();
  const last = tile(page, "Andrei M.");
  await last.scrollIntoViewIfNeeded();
  const [below, above] = [await message.boundingBox(), await last.boundingBox()];
  expect(above!.y + above!.height).toBeLessThanOrEqual(below!.y);
});

test("players no message could reach are there to be called (COURTAL-334)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  const player = { customerPhone: "+40700000150", courtName: "Teren 2", startsAt: "2026-12-19T17:00:00Z" };
  calendar.schedule.playersToCall = [
    { ...player, bookingId: "gone-1", change: "moved", customerName: "Maria P." },
    { ...player, bookingId: "gone-2", change: "cancelled", customerName: null },
  ];
  await page.goto("/");

  const strip = page.getByRole("region", { name: "Jucători de sunat" });
  const maria = strip.getByRole("listitem").filter({ hasText: "Maria P." });
  await expect(maria).toContainText("a fost mutat: Sâmbătă, 19 dec, 19:00, Teren 2");
  await expect(maria.getByRole("link")).toHaveAttribute("href", "tel:+40700000150");
  await expect(strip.getByRole("listitem").nth(1)).toContainText("Jucător are rezervarea anulată");
  await expectLayoutOk(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Not saved: they stay, and it says so.
  calendar.refuse = 500;
  await maria.getByRole("button", { name: "Am sunat: Maria P." }).click();
  await expect(strip.getByRole("alert")).not.toBeEmpty();
  await expect(maria).toBeVisible();

  calendar.refuse = undefined;
  await maria.getByRole("button", { name: "Am sunat: Maria P." }).click();
  await expect(strip.getByRole("listitem")).toHaveCount(1);
  await strip.getByRole("button", { name: "Am sunat: Jucător" }).press("Enter");
  await expect(strip).toHaveCount(0);
});

/* What happened to the bookings (COURTAL-332). */

test("what a player did shows while the calendar is open, until someone has seen it", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  await expect(tile(page, "Iarina")).toBeVisible();
  const news = page.getByRole("region", { name: "Ce au făcut jucătorii" });
  await expect(news).toHaveCount(0);

  const maria = booking(1, "15:00", "16:00", "Maria P.", { source: "whatsapp", addedBy: null });
  const vlad = booking(2, "16:00", "17:00", "Vlad M.", {
    source: "app",
    status: "cancelled",
    version: 2,
    collected: { cashRon: 0, cardRon: 120, otherRon: 0 },
  });
  calendar.schedule.bookings = [...calendar.schedule.bookings, maria];
  calendar.schedule.cancelled = [vlad];
  calendar.schedule.playerChanges = [
    { change: "booked", at: "2026-12-17T12:30:10.123456Z", booking: maria },
    { change: "cancelled", at: "2026-12-17T12:30:05Z", booking: vlad },
  ];
  await page.clock.fastForward(30_000);
  await expect(news.getByText("Maria P. a rezervat: Joi, 17 dec, 15:00, Teren 1")).toBeVisible();
  // What a player had paid is to give back (COURTAL-413).
  await expect(news.getByText(/Vlad M\. a anulat: .*De dat înapoi: 120 lei/)).toBeVisible();
  await expect(news.getByText("Vlad M. a anulat: Joi, 17 dec, 16:00, Teren 2")).toBeVisible();
  await expectLayoutOk(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Showing it is seeing it.
  await news.getByRole("button", { name: "Arată rezervarea: Maria P." }).click();
  await expect(card(page, "Maria P.")).toBeVisible();
  await expect(news.getByText("Maria P.")).toHaveCount(0);
  expect(calendar.changes.at(-1)).toEqual({
    call: "POST seen",
    body: { changes: [{ bookingId: "b-1-15:00", at: "2026-12-17T12:30:10.123456Z" }] },
  });
  await page.keyboard.press("Escape");

  // One that could not be saved stays.
  calendar.refuse = 500;
  await news.getByRole("button", { name: "Am văzut: Vlad M." }).click();
  await expect(news.getByRole("alert")).toHaveText("Nu a mers. Încearcă din nou.");
  calendar.refuse = undefined;
  await news.getByRole("button", { name: "Am văzut: Vlad M." }).click();
  await expect(news).toHaveCount(0);
});

test("the tile and the card say who booked, who changed it and what the staff wrote", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.schedule.bookings = [
    booking(1, "15:00", "16:00", "Maria P.", {
      source: "whatsapp",
      addedBy: null,
      member: true,
      note: "Vine cu copiii",
      changedAt: "2026-12-16T16:05:00Z",
      changedBy: "Dan",
    }),
    booking(2, "15:00", "16:00", "Pop A."),
  ];
  await page.goto("/");
  await tile(
    page,
    "Maria P., Plătit, rezervat de jucător, cu abonament, cu notă, 15:00-16:00, Teren 1",
  ).click();
  const maria = card(page, "Maria P.");
  await expect(maria.getByText("Vine cu copiii")).toBeVisible();
  await expect(maria.getByText("Rezervat pe WhatsApp: Luni, 14 dec, 10:12")).toBeVisible();
  await expect(maria.getByText("Schimbat de Dan: Miercuri, 16 dec, 18:05")).toBeVisible();
  await expectLayoutOk(page, { within: '[role="dialog"]' });
  await page.keyboard.press("Escape");

  await tile(page, "Pop A., Plătit, 15:00").click();
  await expect(card(page, "Pop A.").getByText("Adăugat de Ana: Luni, 14 dec, 10:12")).toBeVisible();
  await expect(card(page, "Pop A.").getByText(/^Schimbat/)).toHaveCount(0);
  await card(page, "Pop A.").getByRole("button", { name: "Modifică" }).click();
  await page.getByLabel("Notă pentru echipă").fill("Plătește la final");
  await page.getByRole("button", { name: "Salvează" }).click();
  await expect(tile(page, "Pop A., Plătit, cu notă, 15:00")).toBeVisible();
  expect(calendar.changes).toEqual([
    { call: "PATCH b-2-15:00", body: { version: 1, note: "Plătește la final" } },
  ]);
});

/** COURTAL-427. */
test("the card says who took the money, also after somebody else changed something", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  const money = (at: string, by: string | null, cashRon: number) => ({
    at,
    by,
    cashRon,
    cardRon: 0,
    otherRon: 0,
  });
  calendar.schedule.bookings = [
    booking(1, "15:00", "16:00", "Maria P.", {
      paid: false,
      changedAt: "2026-12-16T16:05:00Z",
      changedBy: "Dan",
      money: [money("2026-12-16T08:00:00Z", "Ana", 120), money("2026-12-16T09:30:00Z", null, -120)],
    }),
  ];
  await page.goto("/");
  await tile(page, "Maria P.").click();
  const maria = card(page, "Maria P.");
  await expect(maria.getByText("Încasat numerar 120 lei, de Ana: Miercuri, 16 dec, 10:00")).toBeVisible();
  await expect(maria.getByText("Scos din încasări 120 lei, numerar: Miercuri, 16 dec, 11:30")).toBeVisible();
  await expect(maria.getByText("Schimbat de Dan: Miercuri, 16 dec, 18:05")).toBeVisible();
  await expectLayoutOk(page, { within: '[role="dialog"]' });
});

/** COURTAL-427: what players did comes above the grid, and leaves it less room. */
test("in the evening the calendar opens at the time now, also with news above it", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.clock.setFixedTime(new Date("2026-12-17T19:30:00Z"));
  calendar.schedule.playerChanges = [1, 2, 3].map((court) => ({
    change: "booked" as const,
    at: "2026-12-17T19:00:00Z",
    booking: { ...booking(court, "22:00", "23:00", `Nou ${court}`), source: "app" as const },
  }));
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Ce au făcut jucătorii" })).toBeVisible();
  await expect(tile(page, "Andrei M.")).toBeInViewport({ ratio: 0.9 });
});

test("on a narrow tablet the plus is not alone on its line", async ({ page }) => {
  await setUpCalendar(page);
  await page.goto("/");
  await expect(tile(page, "Iarina")).toBeVisible();
  for (const width of [650, 700, 740, 767, 780, 820]) {
    await page.setViewportSize({ width, height: 850 });
    const [search, plus] = await Promise.all(
      [page.getByRole("search"), page.getByRole("button", { name: "Rezervare", exact: true })].map((one) =>
        one.boundingBox(),
      ),
    );
    expect(Math.abs(search!.y + search!.height / 2 - plus!.y - plus!.height / 2), `${width}`).toBeLessThan(8);
  }
});

test("a cancelled booking comes back while its time is free", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.schedule.cancelled = [
    booking(2, "19:30", "20:30", "Pop A.", { status: "cancelled", version: 2, changedByPlayer: true }),
  ];
  await page.goto("/");
  await tile(page, "Iarina").click();
  await card(page, "Iarina").getByRole("button", { name: "Anulează" }).click();
  await question(page).getByRole("button", { name: "Anulează" }).click();
  await expect(tile(page, "Iarina")).toHaveCount(0);

  await page.getByText("2 rezervări anulate").click();
  await expect(page.getByText("Pop A. 19:30-20:30, Teren 2. Anulată de jucător")).toBeVisible();
  await expect(page.getByText("Ora e ocupată")).toBeVisible();
  await expect(page.getByRole("button", { name: "Adu înapoi rezervarea: Pop A." })).toHaveCount(0);
  await expect(page.getByText("Iarina 19:00-20:00, Teren 1. Anulată de Ana")).toBeVisible();
  await expectLayoutOk(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("button", { name: "Adu înapoi rezervarea: Iarina" }).click();
  await expect(tile(page, "Iarina, Plătit, 19:00-20:00, Teren 1")).toBeVisible();
  await expect(page.getByText("Rezervarea e din nou în calendar")).toBeVisible();
  await expect(page.getByText("O rezervare anulată")).toBeVisible();
  expect(calendar.changes.at(-1)).toEqual({ call: "POST b-1-19:00 restore", body: { version: 2 } });
});

test("a no-show, a free booking and a whole day blocked say what they are (COURTAL-362)", async ({
  page,
}) => {
  const calendar = await setUpCalendar(page);
  calendar.schedule.bookings = [
    booking(1, "08:00", "09:00", "Vlad M.", { paid: false, noShow: true }),
    booking(1, "15:00", "16:00", "Ana T.", { paid: false, priceRon: 0 }),
  ];
  calendar.schedule.blocks = [
    { ...calendar.schedule.blocks[0], startsAt: "2026-12-16T22:00:00Z", endsAt: "2026-12-17T22:00:00Z" },
  ];
  await page.goto("/");
  await expect(tile(page, "Vlad M.").getByText("Nu a venit")).toBeVisible();
  await tile(page, "Ana T., Nimic de încasat, 15:00-16:00").click();
  await expect(card(page, "Ana T.").getByText("Nimic de încasat")).toBeVisible();
  await expect(card(page, "Ana T.").getByRole("button", { name: "Încasat numerar" })).toHaveCount(0);
  await expectLayoutOk(page, { within: '[role="dialog"]' });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press("Escape");
  await tile(page, /^Blocat, .*, Toată ziua/).click();
  await expect(page.getByRole("dialog").getByText("Toată ziua")).toBeVisible();
});

test("the day says what was collected, how, and what is left (COURTAL-333)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  calendar.schedule.bookings = [
    booking(1, "15:00", "16:00", "Vlad M.", { paidWith: "cash" }),
    booking(2, "15:00", "16:30", "Ana T.", { paidWith: "card" }),
    booking(3, "19:00", "20:00", "Radu I.", { paid: false }),
  ];
  await page.goto("/");
  await expect(page.getByText("Încasat: 300 lei (numerar 120 lei, card 180 lei)")).toBeVisible();
  await expect(page.getByText("De încasat: 120 lei")).toBeVisible();
  await tile(page, "Radu I.").click();
  await card(page, "Radu I.").getByRole("button", { name: "Încasat cu cardul" }).click();
  await expect(page.getByText("Încasat: 420 lei (numerar 120 lei, card 300 lei)")).toBeVisible();
  await expect(page.getByText("De încasat: 0 lei")).toBeVisible();
});

test("what was collected stays when a booking gets longer or is cancelled (COURTAL-349)", async ({
  page,
}) => {
  const calendar = await setUpCalendar(page);
  calendar.schedule.bookings = [
    booking(1, "15:00", "17:00", "Vlad M.", {
      paid: false,
      collected: { cashRon: 120, cardRon: 0, otherRon: 0 },
    }),
    booking(2, "15:00", "16:00", "Ana T.", { paidWith: "card" }),
    booking(3, "19:00", "20:00", "Radu I.", {
      collected: { cashRon: 180, cardRon: 0, otherRon: 0 },
    }),
  ];
  await page.goto("/");
  const total = page.getByText(/^Încasat: /);
  await expect(total).toHaveText("Încasat: 420 lei (numerar 300 lei, card 120 lei)");
  await expect(page.getByText("De încasat: 120 lei")).toBeVisible();
  await expect(page.getByText("De dat înapoi: 60 lei")).toBeVisible();

  // Longer: the difference is still to collect.
  await tile(page, "Vlad M., 120 lei de încasat").click();
  const longer = card(page, "Vlad M.");
  await expect(longer.getByText("Încasat 120 lei din 240 lei.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await longer.getByRole("button", { name: "Încasat cu cardul" }).click();
  await expect(tile(page, "Vlad M., Plătit")).toBeVisible();
  await expect(total).toHaveText("Încasat: 540 lei (numerar 300 lei, card 240 lei)");
  await page.keyboard.press("Escape");

  // Shorter: the card says what to give back, until someone says that they did.
  await tile(page, "Radu I.").click();
  const shorter = card(page, "Radu I.");
  await expect(shorter.getByText("Acum costă 120 lei. De dat înapoi: 60 lei.")).toBeVisible();
  await shorter.getByRole("button", { name: "Am dat înapoi 60 lei" }).click();
  await page
    .getByRole("alertdialog", { name: "Ai dat înapoi 60 lei?" })
    .getByRole("button", { name: "Încă nu" })
    .click();
  await expect(shorter.getByText("Acum costă 120 lei. De dat înapoi: 60 lei.")).toBeVisible();
  await shorter.getByRole("button", { name: "Am dat înapoi 60 lei" }).click();
  await page.getByRole("button", { name: "Da, i-am dat" }).click();
  await expect(shorter.getByText(/De dat înapoi/)).toHaveCount(0);
  expect(calendar.changes.at(-1)?.body).toEqual({ version: 1, gaveBack: true, gaveBackWith: "cash" });
  await page.keyboard.press("Escape");

  // Cancelled: said before, kept in the total, and settled in the list.
  await tile(page, "Ana T.").click();
  await card(page, "Ana T.").getByRole("button", { name: "Anulează" }).click();
  await expect(question(page)).toContainText("S-au încasat 120 lei pentru ea.");
  await question(page).getByRole("button", { name: "Anulează" }).click();
  await expect(page.getByText("De dat înapoi: 120 lei")).toBeVisible();
  await page.getByText("O rezervare anulată").click();
  await expectLayoutOk(page);
  await page.getByRole("button", { name: "Am dat înapoi 120 lei, Ana T." }).click();
  await page.getByRole("button", { name: "Da, i-am dat" }).click();
  await expect(page.getByText(/De dat înapoi/)).toHaveCount(0);
  await expect(page.getByText("O rezervare anulată")).toBeVisible();
});

test("money taken in both ways goes back the same way, and the list says who gave it (COURTAL-432)", async ({
  page,
}) => {
  const calendar = await setUpCalendar(page);
  const paid = {
    status: "cancelled" as const,
    collected: { cashRon: 50, cardRon: 100, otherRon: 0 },
    changedBy: "Ana",
  };
  calendar.schedule.cancelled = [
    booking(1, "15:00", "16:00", "Vlad M.", paid),
    booking(2, "15:00", "16:00", "Radu I.", {
      ...paid,
      collected: { cashRon: 0, cardRon: 0, otherRon: 0 },
      money: [{ at: "2026-12-17T08:05:00Z", by: "Ana", cashRon: 0, cardRon: -120, otherRon: 0 }],
    }),
  ];
  await page.goto("/");
  await page.getByText("2 rezervări anulate").click();
  await expect(page.getByText("Scos din încasări 120 lei, card, de Ana: Joi, 17 dec, 10:05")).toBeVisible();
  await page.getByRole("button", { name: "Am dat înapoi 150 lei, Vlad M." }).click();
  await expect(question(page).getByRole("radio", { name: "Numerar 50 lei, card 100 lei" })).toBeChecked();
  await expect(question(page).getByRole("radio", { name: "Tot numerar" })).toBeVisible();
  await page.getByRole("button", { name: "Da, i-am dat" }).click();
  await expect(page.getByText(/De dat înapoi/)).toHaveCount(0);
  // Without a way of its own, each part goes back the way it came.
  expect(calendar.changes.at(-1)?.body).toEqual({ version: 1, gaveBack: true });
});

test("any day is one choice away (COURTAL-333)", async ({ page }) => {
  await setUpCalendar(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Joi, 17 dec" })).toBeVisible();
  await page.getByLabel("Mergi la data").fill("2027-05-04");
  await expect(page.getByRole("heading", { level: 1, name: "Marți, 4 mai" })).toBeVisible();
});

test("brings back a whole cancelled series, and says which weeks are taken (COURTAL-406)", async ({
  page,
}) => {
  const calendar = await setUpCalendar(page);
  calendar.schedule.cancelled = [
    booking(2, "15:00", "16:00", "Grupa nouă", {
      status: "cancelled",
      seriesId: "series-1",
      nextCancelled: 2,
    }),
  ];
  await page.goto("/");
  await page.getByText("O rezervare anulată").click();
  await page.getByRole("button", { name: "Adu-le pe toate (3): Grupa nouă" }).click();
  await expect(tile(page, "Grupa nouă")).toBeVisible();
  await expect(
    page.getByRole("status").getByText(/Au rămas anulate, pentru că terenul e ocupat: 24 dec/),
  ).toBeVisible();
});

test("money taken today for another day is said next to the day's bookings (COURTAL-409)", async ({
  page,
}) => {
  const calendar = await setUpCalendar(page);
  calendar.schedule.bookings = [booking(1, "15:00", "16:00", "Vlad M.", { paidWith: "cash" })];
  calendar.schedule.taken = [{ day: TODAY, cashRon: 240, cardRon: 120, otherRon: 0 }];
  await page.goto("/");
  await expect(page.getByText("Încasat: 120 lei (numerar 120 lei)")).toBeVisible();
  await expect(
    page.getByText("Primit azi, și pentru alte zile: 360 lei (numerar 240 lei, card 120 lei)"),
  ).toBeVisible();
  await expectLayoutOk(page);

  // The same as the day's bookings: nothing to add.
  calendar.schedule.taken = [{ day: TODAY, cashRon: 120, cardRon: 0, otherRon: 0 }];
  await page.reload();
  await expect(page.getByText("Încasat: 120 lei (numerar 120 lei)")).toBeVisible();
  await expect(page.getByText(/Primit azi/)).toHaveCount(0);
});

test("customers leave the screen when the access was taken away (COURTAL-410)", async ({ page }) => {
  await setUpCalendar(page);
  await page.goto("/");
  await tile(page, "Iarina").click();
  const refused = {
    status: 403,
    contentType: "application/problem+json",
    body: JSON.stringify({
      type: "https://courtal.app/problems/not-a-venue-admin",
      title: "No",
      status: 403,
    }),
  };
  await page.route("**/api/v1/management/**", (route) => route.fulfill(refused));
  await card(page, "Iarina").getByRole("button", { name: "Anulează" }).click();
  await question(page).getByRole("button", { name: "Anulează" }).click();
  await expect(page.getByText(/Contul acesta nu/)).toBeVisible();
  await expect(tile(page, "Iarina")).toHaveCount(0);
});

test("a court removed meanwhile is said once, and leaves the choices (COURTAL-410)", async ({ page }) => {
  const calendar = await setUpCalendar(page);
  await page.goto("/");
  // A click does nothing until the bookings are here.
  await expect(tile(page, "Iarina")).toBeVisible();
  const spot = await spotAt(page, 1, "12:15");
  await page.mouse.click(spot.x, spot.y);
  const open = page.locator('section[role="dialog"]');
  await open.getByLabel("Nume", { exact: true }).fill("Dan P.");
  calendar.venue = { ...calendar.venue, courts: calendar.venue.courts.slice(1) };
  const removed = (route: Route) =>
    route.fulfill({
      status: 404,
      contentType: "application/problem+json",
      body: JSON.stringify({
        type: "https://courtal.app/problems/court-not-found",
        title: "No",
        status: 404,
      }),
    });
  await page.route("**/api/v1/management/bookings", removed);
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(open.getByText("Teren 1 nu mai e în calendar. Alege alt teren.")).toBeVisible();
  await expect(open.getByLabel("Nume", { exact: true })).toHaveValue("Dan P.");

  // The court the form shows as chosen is the one that is sent (COURTAL-413).
  await page.unroute("**/api/v1/management/bookings", removed);
  await open.getByRole("button", { name: "Salvează" }).click();
  await expect(open).toHaveCount(0);
  expect(calendar.changes.at(-1)?.body).toMatchObject({ courtId: "court-2", customerName: "Dan P." });
});
