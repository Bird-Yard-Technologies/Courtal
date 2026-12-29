import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import {
  booking,
  day,
  ENJOY,
  expectAccessible,
  opened,
  setUpCourts as setUp,
  sheet,
  time,
} from "./court-fixtures";

/*
 * Booking a court in the app (COURTAL-276): a venue's free and taken times, booking one, "Your courts" on the Games
 * tab, moving and cancelling. The venue's calendar is a stand-in (court-fixtures.ts).
 */

test("a booking further ahead says from when a game can be on it (COURTAL-353)", async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL, [booking("01", "2026-12-20T17:00:00Z")]);
  await page.goto(`/games?sheet=booking:${booking("01", "2026-12-20T17:00:00Z").id}`);
  await opened(page, "booking");
  const mine = sheet(page, "booking");
  await expect(mine.getByText("You can organise a game on it from Monday 14 December.")).toBeVisible();
  // Into the phone's calendar, and the way there (COURTAL-356).
  await expect(mine.getByRole("link", { name: "Add to calendar" })).toHaveAttribute(
    "href",
    /^\/api\/v1\/me\/court-bookings\/[^/]+\/calendar\.ics$/,
  );
  await expect(mine.getByRole("link", { name: /^Open in Google Maps/ })).toHaveAttribute(
    "href",
    /^https:\/\/www\.google\.com\/maps\/search\//,
  );
  await expect(mine.getByRole("button", { name: "Organise a game on it" })).toHaveCount(0);
  await expectAccessible(page, "booking");
});

test("books a free time from the venue sheet", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL, [], ["2026-12-11T17:00:00Z"]);
  await page.goto("/courts?sheet=venue:enjoy");
  await opened(page, "venue");
  // Booked here, so there is no phone button; and what the badge says is true.
  await expect(sheet(page, "venue").getByText("Book online")).toBeVisible();
  await expect(sheet(page, "venue").getByRole("link", { name: "Call venue" })).toHaveCount(0);
  await sheet(page, "venue").getByRole("button", { name: "Book a court" }).click();
  await opened(page, "court");

  // Today: nothing before an hour from now.
  await expect(page.getByRole("heading", { name: "Thursday 10 December" })).toBeVisible();
  await expect(time(page, "16:00")).toBeVisible();
  await expect(time(page, "15:00")).toHaveCount(0);
  // An hour from now is within the venue's four hours: said before it is booked (COURTAL-344).
  const final = sheet(page, "court").getByText(/It is too close to the start to move or cancel it here/);
  await time(page, "16:00").click();
  await expect(final).toBeVisible();
  await expectAccessible(page, "court");

  await day(page, "Friday 11 December").click();
  await expect(time(page, "19:00")).toContainText("Taken");
  await page.getByRole("radio", { name: "90 min" }).click();
  // An hour and a half from 18:00 runs into the taken hour.
  await expect(time(page, "18:00")).toContainText("Taken");
  await expect(sheet(page, "court").getByRole("button", { name: "Pick a time" })).toBeDisabled();
  await expectAccessible(page, "court");

  await time(page, "17:00").click();
  await expect(time(page, "17:00")).toHaveAttribute("aria-pressed", "true");
  await expect(sheet(page, "court").getByText("Friday 11 Dec, 17:00-18:30")).toBeVisible();
  await expect(final).toHaveCount(0);
  await expectAccessible(page, "court");
  await sheet(page, "court").getByRole("button", { name: "Book for 195 RON" }).click();

  await opened(page, "booking");
  const mine = sheet(page, "booking");
  await expect(mine.getByText("Friday 11 December, 17:00-18:30")).toBeVisible();
  await expect(mine.getByText("Teren 1")).toBeVisible();
  await expect(mine.getByText("You can move or cancel it until Friday 11 December, 13:00.")).toBeVisible();
  await expectAccessible(page, "booking");
  expect(server.posts).toHaveLength(1);
  expect(server.posts[0]).toMatchObject({
    venueId: "enjoy",
    sportId: "tennis",
    lengthMinutes: 90,
    priceRon: 195,
  });
  expect(server.posts[0].idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
});

test("the venue sheet says what its calendar knows, and shows where it is (COURTAL-331)", async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL);
  await page.route("**/api/v1/venues/enjoy", (route) =>
    route.fulfill({
      json: { ...ENJOY, location: { lat: 46.770424, lng: 23.631182 }, locationSource: "openstreetmap" },
    }),
  );
  await page.route("**/api/v1/venues?*", (route) =>
    route.fulfill({ json: { items: [], nextCursor: null, total: 0 } }),
  );
  await page.goto("/courts?sheet=venue:enjoy");
  const venue = sheet(page, "venue");
  for (const text of [
    "From 120 RON an hour",
    "5 courts, 3 covered",
    "Clay",
    "Every day 07:00-22:00",
    "Dressing rooms and showers. Free parking.",
  ]) {
    await expect(venue.getByText(text, { exact: true })).toBeVisible();
  }
  await expect(venue.getByRole("img", { name: /^Map: / })).toBeAttached();
  await expect(venue.getByRole("link", { name: /Open in Google Maps/ })).toHaveAttribute(
    "href",
    /^https:\/\/www\.google\.com\/maps\/search/,
  );
  await expectLayoutOk(page, { within: 'dialog[data-sheet="venue"]' });

  // Nothing is made up for a venue that has no calendar here.
  await page.goto("/courts?sheet=venue:porumb");
  await expect(venue.getByText("Address")).toBeVisible();
  await expect(venue.getByText("Opening hours")).toHaveCount(0);
  await expect(venue.getByText("Price", { exact: true })).toHaveCount(0);
  await expect(venue.getByRole("img", { name: /^Map: / })).toHaveCount(0);
});

/** Seven of the fourteen days fit; a mouse has nothing to swipe (COURTAL-345). */
test("with a mouse, arrows lead to the later days", async ({ page, baseURL, isMobile }) => {
  test.skip(isMobile, "swiping works there");
  await setUp(page, baseURL);
  await page.goto("/courts?sheet=court:enjoy");
  await opened(page, "court");
  const s = sheet(page, "court");
  const last = s.getByRole("group", { name: "Day" }).getByRole("button").last();
  await expect(last).not.toBeInViewport();
  await expect(s.getByRole("button", { name: "Earlier days" })).toHaveCount(0);
  const later = s.getByRole("button", { name: "Later days" });
  await later.click();
  await expect(s.getByRole("button", { name: "Earlier days" })).toBeVisible();
  while (await later.count()) {
    await later.click({ timeout: 2000 }).catch(() => {});
  }
  await expect(last).toBeInViewport({ ratio: 1 });
  await last.click();
  await expect(last).toHaveAttribute("aria-pressed", "true");
});

test("says when a time was just taken and shows the ones still free", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL);
  await page.goto("/courts?sheet=court:enjoy");
  await opened(page, "court");
  await time(page, "19:00").click();
  server.taken.push("2026-12-10T17:00:00Z");
  await page.getByRole("button", { name: "Book for 130 RON" }).click();

  await expect(page.getByText("Someone just took that time. These are still free.")).toBeVisible();
  await expect(time(page, "19:00")).toContainText("Taken");
  await expect(page.getByRole("button", { name: "Pick a time" })).toBeDisabled();
  expect(server.bookings).toHaveLength(0);

  await time(page, "20:00").click();
  await page.getByRole("button", { name: "Book for 130 RON" }).click();
  await opened(page, "booking");
  // Another booking, so another key.
  expect(server.posts[0].idempotencyKey).not.toBe(server.posts[1].idempotencyKey);
});

test("sends the same key again when no answer came", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL);
  const keys: unknown[] = [];
  await page.route("**/api/v1/me/court-bookings", (route) => {
    if (route.request().method() !== "POST" || keys.length) return route.fallback();
    keys.push(route.request().postDataJSON().idempotencyKey);
    return route.abort();
  });
  await page.goto("/courts?sheet=court:enjoy");
  await opened(page, "court");
  await time(page, "19:00").click();
  await page.getByRole("button", { name: "Book for 130 RON" }).click();
  await expect(sheet(page, "court").getByText("That did not work. Try again.")).toBeVisible();
  await page.getByRole("button", { name: "Book for 130 RON" }).click();
  await opened(page, "booking");
  expect(server.posts[0].idempotencyKey).toBe(keys[0]);
});

test("a taken time can be waited for, seen on the Games tab and given up (COURTAL-399)", async ({
  page,
  baseURL,
}) => {
  const server = await setUp(page, baseURL, [], ["2026-12-11T17:00:00Z"]);
  await page.goto("/courts?sheet=court:enjoy:tennis");
  await opened(page, "court");
  const court = sheet(page, "court");
  await day(page, "Friday 11 December").click();
  await expect(court.getByText(/^Tap a taken time/)).toBeVisible();
  await time(page, "19:00").click();
  await expect(court.getByText("Friday 11 Dec, 19:00-20:00")).toBeVisible();
  await expect(court.getByText(/we do not hold it for you/)).toBeVisible();
  await expectAccessible(page, "court");
  await court.getByRole("button", { name: "Tell me if it becomes free" }).click();
  await expect(court.getByRole("button", { name: "Stop telling me" })).toBeVisible();
  await expect(time(page, "19:00")).toContainText("We tell you");
  await expectAccessible(page, "court");
  expect(server.posts).toEqual([
    { venueId: "enjoy", sportId: "tennis", startsAt: "2026-12-11T17:00:00.000Z", lengthMinutes: 60 },
  ]);

  await page.goto("/games");
  const waiting = page.getByRole("region", { name: "Times you wait for" });
  await expectLayoutOk(page);
  await waiting.getByRole("button", { name: /^Friday 11 Dec, 19:00-20:00/ }).click();
  await opened(page, "court");
  await expect(page.getByRole("heading", { name: "Friday 11 December" })).toBeVisible();
  await court.getByRole("button", { name: "Stop telling me" }).click();
  await expect(court.getByRole("button", { name: "Tell me if it becomes free" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(waiting).toHaveCount(0);
});

test("the notification's link opens the hour that became free, ready to book (COURTAL-399)", async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL);
  await page.goto(`/courts?sheet=court:enjoy:tennis:60:${Date.parse("2026-12-11T17:00:00Z") / 1000}`);
  await opened(page, "court");
  await expect(page.getByRole("heading", { name: "Friday 11 December" })).toBeVisible();
  await expect(time(page, "19:00")).toHaveAttribute("aria-pressed", "true");
  await sheet(page, "court").getByRole("button", { name: "Book for 130 RON" }).click();
  await opened(page, "booking");
});

test("your courts are on the Games tab, and one can be moved", async ({ page, baseURL }) => {
  const server = await setUp(
    page,
    baseURL,
    [booking("01", "2026-12-12T17:00:00Z")],
    ["2026-12-12T18:00:00Z"],
  );
  await page.goto("/games");
  const row = page.getByRole("button", { name: /^Saturday 12 Dec, 19:00-20:00/ });
  await expect(page.getByRole("heading", { name: "Your courts" })).toBeVisible();
  await expectLayoutOk(page);
  await row.click();
  await opened(page, "booking");
  await page.getByRole("button", { name: "Move booking" }).click();
  await opened(page, "court-move");

  // It starts on the booking's own day, where its own time is free for it and there is nothing to move yet.
  await expect(page.getByRole("heading", { name: "Saturday 12 December" })).toBeVisible();
  await time(page, "19:00").click();
  await expect(sheet(page, "court-move").getByRole("button", { name: "Pick a time" })).toBeDisabled();
  await expect(time(page, "20:00")).toBeDisabled();
  await time(page, "21:00").click();
  await expectAccessible(page, "court-move");
  await page.getByRole("button", { name: "Move for 130 RON" }).click();

  await expect(sheet(page, "booking").getByText("Saturday 12 December, 21:00-22:00")).toBeVisible();
  await expect(sheet(page, "court-move")).toHaveCount(0);
  expect(server.posts).toEqual([{ startsAt: "2026-12-12T19:00:00.000Z", lengthMinutes: 60, priceRon: 130 }]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /^Saturday 12 Dec, 21:00-22:00/ })).toBeVisible();
});

test("your courts come first on the Games tab, and the next one is on Home (COURTAL-385)", async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL, [
    booking("01", "2026-12-11T17:00:00Z", { gameId: "c0b1a2d3-1111-4111-8111-111111111111" }),
    booking("02", "2026-12-12T17:00:00Z"),
    booking("03", "2026-12-13T17:00:00Z"),
    booking("04", "2026-12-14T17:00:00Z"),
  ]);
  await page.goto("/games");
  const courts = page.getByRole("region", { name: "Your courts" });
  await expect(courts.getByRole("listitem")).toHaveCount(2);
  const top = async (of: ReturnType<typeof page.getByRole>) => (await of.boundingBox())!.y;
  expect(await top(courts)).toBeLessThan(await top(page.getByRole("radio", { name: "Calendar" })));
  await expectLayoutOk(page);
  await courts.getByRole("button", { name: "Show all (4)" }).click();
  await expect(courts.getByRole("listitem")).toHaveCount(4);

  // On Home, without the one whose game has its own card there.
  await page.goto("/");
  const next = page.getByRole("region", { name: "Your next court" });
  await expect(next.getByRole("button")).toHaveCount(1);
  await expectLayoutOk(page);
  await next.getByRole("button", { name: /^Saturday 12 Dec, 19:00-20:00/ }).click();
  await opened(page, "booking");
});

test("your courts are on the profile, above your games (COURTAL-434)", async ({ page, baseURL }) => {
  await setUp(page, baseURL, [booking("02", "2026-12-12T17:00:00Z")]);
  await page.goto("/profile");
  const courts = page.getByRole("region", { name: "Your courts" });
  const row = courts.getByRole("button", { name: /^Saturday 12 Dec, 19:00-20:00/ });
  await expect(row).toBeVisible();
  const games = page.getByRole("region", { name: "Your games" });
  expect((await courts.boundingBox())!.y).toBeLessThan((await games.boundingBox())!.y);
  await expectLayoutOk(page);
  await row.click();
  await opened(page, "booking");
});

test("shows that the times are on their way on a slow connection (COURTAL-385)", async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL);
  let answer = () => {};
  const waiting = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/api/v1/venues/enjoy/court-times?*", async (route) => {
    await waiting;
    await route.fallback();
  });
  await page.goto("/courts?sheet=court:enjoy");
  await opened(page, "court");
  const loading = sheet(page, "court").getByRole("status").filter({ hasText: "Loading the times" });
  await expect(loading).toBeVisible();
  await expectAccessible(page, "court");
  answer();
  await expect(time(page, "16:00")).toBeVisible();
  await expect(loading).toHaveCount(0);
});

test("cancels a booking after asking", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL, [booking("01", "2026-12-12T17:00:00Z")]);
  await page.goto(`/games?sheet=booking:${server.bookings[0].id}`);
  await opened(page, "booking");
  await sheet(page, "booking").getByRole("button", { name: "Cancel booking" }).click();
  const ask = page.getByRole("alertdialog", { name: "Cancel this booking?" });
  await expect(ask).toContainText("Saturday 12 Dec, 19:00-20:00. The court becomes free for others.");
  await ask.getByRole("button", { name: "Keep it" }).click();
  expect(server.posts).toHaveLength(0);

  await sheet(page, "booking").getByRole("button", { name: "Cancel booking" }).click();
  await ask.getByRole("button", { name: "Cancel booking" }).click();
  await expect(sheet(page, "booking").getByText("Cancelled by you")).toBeVisible();
  await expect(sheet(page, "booking").getByRole("button", { name: "Move booking" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Your courts" })).toHaveCount(0);
});

test("says what the venue recorded: paid, and to ask about the money once cancelled (COURTAL-390)", async ({
  page,
  baseURL,
}) => {
  const paid = booking("01", "2026-12-11T17:00:00Z", { paid: true });
  const off = booking("02", "2026-12-12T17:00:00Z", {
    paid: true,
    status: "cancelled",
    cancelledBy: "venue",
  });
  await setUp(page, baseURL, [paid, off]);
  await page.goto(`/games?sheet=booking:${paid.id}`);
  await opened(page, "booking");
  await expect(
    sheet(page, "booking").getByText(/^You paid at the venue\. You can move or cancel it/),
  ).toBeVisible();
  await page.goto(`/games?sheet=booking:${off.id}`);
  await opened(page, "booking");
  await expect(
    sheet(page, "booking").getByText("You had already paid. Ask the venue about your money."),
  ).toBeVisible();
  await expectAccessible(page, "booking");
});

test("too late to change: it says so and gives the phone", async ({ page, baseURL }) => {
  // Starts at 17:00 today, and the club wants to know four hours before.
  const server = await setUp(page, baseURL, [booking("01", "2026-12-10T15:00:00Z")]);
  await page.goto(`/games?sheet=booking:${server.bookings[0].id}`);
  await opened(page, "booking");
  const mine = sheet(page, "booking");
  await expect(mine.getByText("It is too late to change it here. Call the venue.")).toBeVisible();
  await expect(mine.getByRole("button", { name: "Move booking" })).toHaveCount(0);
  await expect(mine.getByRole("button", { name: "Cancel booking" })).toHaveCount(0);
  await expect(mine.getByRole("link", { name: "Call venue" })).toHaveAttribute("href", "tel:+40700000000");
  await expectAccessible(page, "booking");
});

test("the notice can run out while the booking is open", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL, [booking("01", "2026-12-12T17:00:00Z")]);
  server.refuse = "too-late-to-change";
  await page.goto(`/games?sheet=booking:${server.bookings[0].id}`);
  await opened(page, "booking");
  await sheet(page, "booking").getByRole("button", { name: "Cancel booking" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByRole("status")).toContainText("It is too late to change it here. Call the venue.");
});

test("a venue without the calendar keeps its phone button", async ({ page, baseURL }) => {
  await setUp(page, baseURL);
  await page.goto("/courts?sheet=venue:porumb");
  await opened(page, "venue");
  await expect(sheet(page, "venue").getByRole("link", { name: "Call venue" })).toBeVisible();
  await expect(sheet(page, "venue").getByRole("button", { name: "Book a court" })).toHaveCount(0);
  await expect(sheet(page, "venue").getByText("Phone only")).toBeVisible();
});

test("the link in a notification's email opens the booking", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL, [booking("01", "2026-12-12T17:00:00Z")]);
  await page.goto(`/bookings/${server.bookings[0].id}`);
  await opened(page, "booking");
  await expect(sheet(page, "booking").getByText("Saturday 12 December, 19:00-20:00")).toBeVisible();
});
