import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { booking, setUpCalendar, spotAt, tile } from "./calendar-fixtures";
import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

// The venue calendar on phones, at each project's own size, and on a tablet held upright (COURTAL-245).
const PORT = process.env.E2E_PORT ?? 3100;
test.use({ baseURL: `http://management.localhost:${PORT}`, locale: "ro-RO" });

const court = (page: Page) => page.getByRole("combobox", { name: "Teren", exact: true });

/** `within` what is open on top of the page, which hides what is under it. */
async function expectGood(page: Page, within?: string) {
  await expectLayoutOk(page, { within });
  expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id)).toEqual([]);
}

test.describe("on a phone", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name === "desktop", "At phone sizes.");
  });

  test("the day shows one court, and another one is a choice away", async ({ page }) => {
    await setUpCalendar(page);
    await page.goto("/");
    await expect(page.getByRole("region").getByRole("heading", { level: 2 })).toHaveText(["Teren 1"]);
    await expect(tile(page, "Iarina")).toBeVisible();
    await expect(tile(page, "Ionescu D.")).toHaveCount(0);
    await expectGood(page);

    await court(page).selectOption("Teren 2");
    await tile(page, "Ionescu D.").click();
    await expect(page.getByRole("dialog", { name: "Ionescu D." })).toBeInViewport({ ratio: 1 });
    await expectGood(page, '[role="dialog"]');
  });

  test("money to give back on another court is there too (COURTAL-362)", async ({ page }) => {
    const calendar = await setUpCalendar(page);
    const cash = (cashRon: number) => ({ collected: { cashRon, cardRon: 0, otherRon: 0 } });
    calendar.schedule.bookings.push(booking(3, "15:00", "16:00", "Vlad M.", cash(150)));
    calendar.schedule.cancelled = [
      booking(2, "15:00", "16:00", "Pop A.", { status: "cancelled", version: 2, ...cash(120) }),
      booking(2, "16:00", "17:00", "Nimeni", { status: "cancelled", version: 2, paid: false, ...cash(0) }),
    ];
    await page.goto("/");
    await page.getByText("O rezervare anulată").click();
    await expect(page.getByRole("button", { name: "Am dat înapoi 120 lei, Pop A." })).toBeVisible();
    await expectGood(page);
    await page.getByRole("button", { name: "Vlad M., Teren 3, 30 lei" }).click();
    await expect(page.getByRole("dialog", { name: "Vlad M." })).toBeVisible();
    await expect(court(page)).toHaveValue("court-3");
  });

  test("a booking is added in a panel over the whole screen, and its court shows after", async ({ page }) => {
    const calendar = await setUpCalendar(page);
    await page.goto("/");
    await expect(tile(page, "Iarina")).toBeVisible();
    await page.getByRole("button", { name: "Rezervare", exact: true }).click();
    const panel = page.getByRole("dialog");
    const { width, height } = await page.evaluate(() => ({
      width: document.documentElement.clientWidth,
      height: window.innerHeight,
    }));
    const box = (await panel.boundingBox())!;
    expect([box.x, box.y]).toEqual([0, 0]);
    expect(Math.abs(box.width - width)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.height - height)).toBeLessThanOrEqual(1);
    // Nothing under it can be reached.
    await expect(page.getByRole("navigation")).toHaveCount(0);
    await expect(page.getByRole("region")).toHaveCount(0);
    await expectGood(page);

    await panel.getByLabel("Nume", { exact: true }).fill("Mara T.");
    await panel.getByRole("radio", { name: "Teren 3" }).click();
    await page.keyboard.press("Tab");
    await panel.getByRole("button", { name: "Salvează" }).click();
    await expect(panel).toHaveCount(0);
    expect(calendar.changes).toHaveLength(1);
    await expect(court(page)).toHaveValue("court-3");
    await expect(tile(page, "Mara T.")).toBeVisible();
    await expect(page.getByRole("navigation")).toBeVisible();
  });

  test("Back with a form open shows the page before, and forward the form (COURTAL-358)", async ({
    page,
  }) => {
    await setUpCalendar(page);
    await page.goto("/members");
    await expect(page.getByRole("heading", { level: 1, name: "Abonamente" })).toBeVisible();
    await page.getByRole("link", { name: "Rezervări" }).click();
    await expect(tile(page, "Iarina")).toBeVisible();
    await page.getByRole("button", { name: "Rezervare", exact: true }).click();
    await page.getByRole("dialog").getByLabel("Nume", { exact: true }).fill("Mara T.");

    await page.goBack();
    await expect(page).toHaveURL(/\/members$/);
    await expect(page.getByRole("heading", { level: 1, name: "Abonamente" })).toBeVisible();
    await expect(page.getByRole("navigation")).toBeVisible();
    await expectGood(page);

    await page.goForward();
    await expect(page.getByRole("dialog").getByLabel("Nume", { exact: true })).toHaveValue("Mara T.");
    await expect(page.getByRole("navigation")).toHaveCount(0);
  });

  test("at 200% text the page scrolls down to the bookings (COURTAL-407)", async ({ page }) => {
    await setUpCalendar(page);
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        document.documentElement.style.fontSize = "200%";
      });
    });
    await page.goto("/");
    const day = page.getByRole("region");
    await expect(tile(page, "Iarina")).toBeAttached();
    expect((await day.boundingBox())!.height).toBeGreaterThan(300);
    await tile(page, "Iarina").scrollIntoViewIfNeeded();
    await expect(tile(page, "Iarina")).toBeInViewport();
    await tile(page, "Iarina").click();
    await expect(page.getByRole("dialog", { name: "Iarina" })).toBeVisible();
  });

  test("the whole week fits, and a booking in it opens", async ({ page }) => {
    await setUpCalendar(page);
    await page.goto("/?view=week");
    await expect(page.getByRole("region").getByRole("heading", { level: 2 })).toHaveCount(7);
    const sideways = await page
      .getByRole("region")
      .evaluate((region) => region.scrollWidth - region.clientWidth);
    expect(sideways).toBeLessThanOrEqual(1);
    await expectGood(page);
    await tile(page, "Iarina").click();
    await expect(page.getByRole("dialog", { name: "Iarina" })).toBeInViewport({ ratio: 1 });
  });

  test("what players did is one line until it is asked for (COURTAL-352)", async ({ page }) => {
    const calendar = await setUpCalendar(page);
    const at = "2026-12-17T12:30:10Z";
    calendar.schedule.playerChanges = ["Maria P.", "Vlad M.", "Ana T."].map((name, i) => ({
      change: "booked" as const,
      at,
      booking: booking(1, `${10 + i}:00`, `${11 + i}:00`, name, { source: "app", addedBy: null }),
    }));
    await page.goto("/");
    const news = page.getByRole("region", { name: "Ce au făcut jucătorii" });
    const line = news.getByRole("button", { name: "Ce au făcut jucătorii: 3" });
    await expect(line).toBeVisible();
    await expect(news.getByText("Maria P.")).toBeHidden();
    expect((await news.boundingBox())!.height).toBeLessThanOrEqual(70);
    await expectGood(page);

    await line.click();
    await expect(news.getByText("Maria P. a rezervat: Joi, 17 dec, 10:00, Teren 1")).toBeVisible();
    await expectGood(page);
    await news.getByRole("button", { name: "Le-am văzut pe toate" }).click();
    await expect(news).toHaveCount(0);
  });

  test("held sideways, the courts keep their room when there is news (COURTAL-413)", async ({ page }) => {
    const calendar = await setUpCalendar(page);
    calendar.schedule.playerChanges = ["Maria P.", "Vlad M.", "Ana T."].map((name, i) => ({
      change: "booked" as const,
      at: "2026-12-17T12:30:10Z",
      booking: booking(1, `${10 + i}:00`, `${11 + i}:00`, name, { source: "app", addedBy: null }),
    }));
    for (const size of [
      { width: 844, height: 390 },
      { width: 667, height: 375 },
    ]) {
      await page.setViewportSize(size);
      await page.goto("/");
      await expect(page.getByRole("button", { name: "Ce au făcut jucătorii: 3" })).toBeVisible();
      await tile(page, "Iarina").click();
      await expect(page.getByRole("dialog", { name: "Iarina" })).toBeInViewport({ ratio: 1 });
      await page.keyboard.press("Escape");
    }
  });

  test("the other pages fit too", async ({ page }) => {
    await setUpCalendar(page);
    await page.goto("/");
    await page.getByRole("navigation").getByRole("link", { name: "Setări" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Terenuri" })).toBeVisible();
    await expectGood(page);
    await page.getByRole("button", { name: "Modifică Teren 1" }).click();
    await expect(page.getByLabel("Nume", { exact: true })).toBeVisible();
    await expectGood(page);

    await page.goto("/settings/prices");
    await page.getByRole("button", { name: "Adaugă un preț" }).click();
    await expectGood(page);
    for (const [path, title] of [
      ["/settings/hours", "Program"],
      ["/settings/players", "Pentru jucători"],
      ["/members", ""],
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expectGood(page);
    }
  });
});

test.describe("on a computer with text at 200%", () => {
  test.use({ viewport: { width: 1280, height: 850 }, isMobile: false, hasTouch: false });

  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "text-zoom-200", "Only with large text.");
  });

  for (const [view, path] of [
    ["day", "/"],
    ["week", "/?view=week"],
  ]) {
    test(`the ${view} is all there, and a booking is added`, async ({ page }) => {
      const calendar = await setUpCalendar(page);
      await page.goto(path);
      await expect(tile(page, "Iarina")).toBeVisible();
      // The bookings scroll in their own frame, both ways. The page itself does not.
      const wider = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(wider).toBeLessThanOrEqual(0);
      await expectLayoutOk(page, { within: "nav" });
      expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id)).toEqual([]);

      await page.getByRole("button", { name: "Rezervare", exact: true }).click();
      const panel = page.getByRole("dialog");
      await expectGood(page, '[role="dialog"]');
      await panel.getByLabel("Nume", { exact: true }).fill("Mara T.");
      await panel.getByRole("button", { name: "Salvează" }).click();
      await expect(panel).toHaveCount(0);
      expect(calendar.changes).toHaveLength(1);
      await expect(tile(page, "Mara T.")).toBeVisible();
    });
  }
});

test.describe("on a tablet held upright", () => {
  test.use({ viewport: { width: 768, height: 1024 } });

  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "Once is enough.");
  });

  test("five courts fit above the menu, and the panel opens next to them", async ({ page }) => {
    await setUpCalendar(page, 5);
    await page.goto("/");
    const region = page.getByRole("region");
    await expect(region.getByRole("heading", { level: 2 })).toHaveCount(5);
    expect(await region.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await expectGood(page);
    // Names have the whole width of their court, and the date and the week are never cut (COURTAL-352).
    const cut = (of: string) =>
      page.evaluate(
        (selector) =>
          [...document.querySelectorAll<HTMLElement>(selector)]
            .filter((one) => one.scrollWidth > one.clientWidth)
            .map((one) => one.textContent),
        of,
      );
    expect(await cut("[role='region'] button > [class*='name'], h1")).toEqual([]);
    await page.goto("/?view=week&date=2026-12-30");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("28 dec-3 ian");
    expect(await cut("h1")).toEqual([]);
    // The plus is never alone on the second line (COURTAL-407).
    const search = (await page.getByRole("search").boundingBox())!;
    const plus = (await page.getByRole("button", { name: "Rezervare", exact: true }).boundingBox())!;
    expect(Math.abs(search.y - plus.y)).toBeLessThan(4);
    expect(await region.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await page.goto("/");

    await page.getByRole("button", { name: "Rezervare", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(region).toBeVisible();
    await expectGood(page);
    for (const path of ["/?view=week", "/settings", "/settings/prices", "/members"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectGood(page);
    }
  });

  test("a long date, and the last court, both stay in view (COURTAL-432)", async ({ page }) => {
    await setUpCalendar(page, 5);
    // At every width up to a tablet held sideways, the search and the plus share a line.
    for (const width of [700, 768, 800, 819, 820, 900]) {
      await page.setViewportSize({ width, height: 1024 });
      for (const date of ["2026-12-30", "2027-01-02"]) {
        await page.goto(`/?date=${date}`);
        const search = (await page.getByRole("search").boundingBox())!;
        const plus = (await page.getByRole("button", { name: "Rezervare", exact: true }).boundingBox())!;
        expect(Math.abs(search.y - plus.y), `${date} at ${width} px`).toBeLessThan(4);
      }
    }

    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/");
    await expect(tile(page, "Iarina")).toBeVisible();
    const { x, y } = await spotAt(page, 5, "15:15");
    await page.mouse.click(x, y);
    await expect(page.getByRole("dialog")).toBeVisible();
    // The panel leaves room for fewer courts: the one being booked is one of them.
    await expect(page.locator("[data-chosen]")).toBeInViewport({ ratio: 0.95 });
  });
});
