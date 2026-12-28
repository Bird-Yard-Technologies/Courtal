import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import { opened, setUpCourts, sheet, time } from "./court-fixtures";

/* What you already have at a time is said before you book something else then, and you can go on (COURTAL-421). */

test("says what you already have at that time before you book", async ({ page, baseURL }) => {
  await setUpCourts(page, baseURL);
  const asked: string[] = [];
  await page.route(
    (url) => url.pathname === "/api/v1/me/same-time",
    (route) => {
      const query = new URL(route.request().url()).searchParams;
      asked.push(`${query.get("day")} ${query.get("startTime")} ${query.get("lengthMinutes")}`);
      return route.fulfill({
        json:
          query.get("startTime") === "19:00"
            ? [
                {
                  kind: "game",
                  title: "Tennis singles",
                  venueName: "Baza Sportivă Napoca",
                  startsAt: "2026-12-10T16:30:00Z",
                  endsAt: "2026-12-10T18:00:00Z",
                },
                {
                  kind: "court",
                  title: null,
                  venueName: "Enjoy",
                  startsAt: "2026-12-10T17:00:00Z",
                  endsAt: "2026-12-10T18:00:00Z",
                },
              ]
            : [],
      });
    },
  );
  await page.goto("/courts?sheet=court:enjoy");
  await opened(page, "court");
  const line = sheet(page, "court").getByText(
    "You already have then: Tennis singles, 18:30-20:00; a court at Enjoy, 19:00-20:00.",
  );
  await time(page, "19:00").click();
  await expect(line).toBeVisible();
  await expectLayoutOk(page, { within: 'dialog[data-sheet="court"]' });
  expect(asked).toContain("2026-12-10 19:00 60");
  await time(page, "16:00").click();
  await expect(line).toHaveCount(0);
  await time(page, "19:00").click();
  await expect(line).toBeVisible();
  await sheet(page, "court")
    .getByRole("button", { name: /^Book for/ })
    .click();
  await opened(page, "booking");
});
