import { setUpCalendar } from "./calendar-fixtures";
import { test } from "./fixtures";
const S = process.env.SHOTS!;
test.use({ baseURL: "http://management.localhost:3100", locale: "ro-RO", isMobile: false, hasTouch: false });
test("look", async ({ page, context }, info) => {
  await context.addCookies([
    { name: "courtal_session", value: "e2e", url: "http://management.localhost:3100" },
  ]);
  const calendar = await setUpCalendar(page);
  calendar.members = [
    { id: "m-1", name: "Ionescu D.", phone: "+40700000124", firstDay: "2026-11-01", lastDay: "2026-12-20" },
  ];
  calendar.schedule.bookings = calendar.schedule.bookings.map((one, i) => ({
    ...one,
    paid: i % 2 === 0,
    member: i % 3 === 0,
    collected: i % 2 ? { cashRon: 0, cardRon: 0, otherRon: 0 } : one.collected,
  }));
  const n = info.project.name;
  if (n === "desktop") {
    for (const [w, h] of [
      [768, 900],
      [900, 640],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/?view=week");
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${S}/380-week-${w}.png` });
    }
  } else {
    await page.goto("/members");
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${S}/380-members-${n}.png` });
    await page.goto("/settings/hours");
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${S}/380-hours-${n}.png`, fullPage: true });
  }
});
