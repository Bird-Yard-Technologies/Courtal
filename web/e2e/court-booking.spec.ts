import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * Booking a court in the app (COURTAL-276): a venue's free and taken times, booking one, "Your courts" on the Games
 * tab, moving and cancelling. The mock server only has fixed examples, so this stands in for the venue's calendar:
 * one tennis court, open 08:00 to 22:00 at 130 RON an hour, on Thursday 10 December 2026 at 15:00 in Cluj.
 */

const NOW = "2026-12-10T13:00:00Z";
const HOUR = 3_600_000;

const ME = {
  id: "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63",
  email: "iarina@example.com",
  firstName: "Iarina",
  lastName: null,
  cityId: "cluj",
  mainSport: "all",
  language: "en",
  avatarUrl: null,
  sports: [],
  signInMethods: ["email"],
  createdAt: "2026-11-01T10:00:00Z",
};

const ENJOY = {
  id: "enjoy",
  cityId: "cluj",
  place: null,
  name: "Clubul de Tenis „Enjoy”",
  shortName: "Enjoy",
  sportIds: ["tennis"],
  bookingMethod: "phone",
  bookingNote: "By phone",
  address: "Strada Exemplu 1, Cluj-Napoca",
  bookingUrl: null,
  phone: "+40700000000",
  location: null,
  locationSource: null,
  distanceKm: null,
  photos: [],
  courtBooking: {
    sportIds: ["tennis"],
    rules: {
      slotStepMinutes: 60,
      lengthsMinutes: [60, 90, 120],
      minNoticeMinutes: 60,
      maxDaysAhead: 14,
      cancelNoticeMinutes: 240,
    },
  },
};
const OTHER = { ...ENJOY, id: "porumb", name: "Tenis Club „Ciprian Porumb”", courtBooking: null };

type Booking = {
  id: string;
  venueId: string;
  venueName: string;
  courtName: string;
  sportId: string;
  startsAt: string;
  endsAt: string;
  lengthMinutes: number;
  priceRon: number;
  member: boolean;
  status: "confirmed" | "cancelled";
  cancelledBy: "me" | "venue" | null;
  changeUntil: string;
  gameId: string | null;
};

const booking = (id: string, startsAt: string, changes: Partial<Booking> = {}): Booking => {
  const start = Date.parse(startsAt);
  const minutes = changes.lengthMinutes ?? 60;
  return {
    id: `7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c${id}`,
    venueId: "enjoy",
    venueName: ENJOY.name,
    courtName: "Teren 1",
    sportId: "tennis",
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + minutes * 60_000).toISOString(),
    lengthMinutes: minutes,
    priceRon: (130 * minutes) / 60,
    member: false,
    status: "confirmed",
    cancelledBy: null,
    changeUntil: new Date(start - 4 * HOUR).toISOString(),
    gameId: null,
    ...changes,
  };
};

type Server = {
  bookings: Booking[];
  taken: string[];
  posts: Record<string, unknown>[];
  refuse: string | null;
};

const problem = (route: Route, type: string, status = 409) =>
  route.fulfill({
    status,
    contentType: "application/problem+json",
    json: { type: `https://courtal.app/problems/${type}`, title: type, status },
  });

/** `taken` are starts in UTC that somebody else has, an hour each. */
async function setUp(
  page: Page,
  baseURL: string | undefined,
  bookings: Booking[] = [],
  taken: string[] = [],
) {
  const server: Server = { bookings, taken, posts: [], refuse: null };
  await page.context().addCookies([{ name: "courtal_session", value: "e2e", url: baseURL! }]);
  await page.clock.setFixedTime(new Date(NOW));
  const path = (url: URL) => url.pathname;

  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME }));
  await page.route("**/api/v1/me/games?*", (route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route("**/api/v1/open-games?*", (route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route("**/api/v1/venues?*", (route) =>
    route.fulfill({ json: { items: [ENJOY, OTHER], nextCursor: null, total: 2 } }),
  );
  await page.route(
    (url) => /^\/api\/v1\/venues\/[^/]+$/.test(path(url)),
    (route) => route.fulfill({ json: route.request().url().endsWith("porumb") ? OTHER : ENJOY }),
  );
  await page.route("**/api/v1/venues/enjoy/court-times?*", (route) => {
    const query = new URL(route.request().url()).searchParams;
    const day = query.get("day")!;
    const minutes = Number(query.get("lengthMinutes"));
    const moving = query.get("moving");
    const busy = [
      ...server.taken.map((start) => ({ from: Date.parse(start), to: Date.parse(start) + HOUR })),
      ...server.bookings
        .filter((b) => b.status === "confirmed" && b.id !== moving)
        .map((b) => ({ from: Date.parse(b.startsAt), to: Date.parse(b.endsAt) })),
    ];
    const times = [];
    // 08:00 in Cluj is 06:00 UTC in winter.
    for (let hour = 6; hour * 60 + minutes <= 20 * 60; hour += 1) {
      const from = Date.parse(`${day}T${String(hour).padStart(2, "0")}:00:00Z`);
      const to = from + minutes * 60_000;
      if (from < Date.parse(NOW) + HOUR) continue;
      const free = busy.every((b) => b.to <= from || b.from >= to);
      times.push({
        startsAt: new Date(from).toISOString(),
        endsAt: new Date(to).toISOString(),
        priceRon: free ? (130 * minutes) / 60 : null,
      });
    }
    return route.fulfill({
      json: { day, sportId: "tennis", lengthMinutes: minutes, memberUntil: null, times },
    });
  });
  await page.route(
    (url) => path(url).startsWith("/api/v1/me/court-bookings"),
    (route) => {
      const request = route.request();
      const [, id, action] = path(new URL(request.url())).match(
        /court-bookings(?:\/([^/]+))?(?:\/([^/]+))?$/,
      )!;
      const mine = server.bookings.find((b) => b.id === id);
      if (request.method() === "GET") {
        if (!id) {
          const items = server.bookings.filter((b) => b.status === "confirmed");
          return route.fulfill({ json: { items, nextCursor: null } });
        }
        return mine ? route.fulfill({ json: mine }) : problem(route, "booking-not-found", 404);
      }
      const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
      server.posts.push(body);
      if (server.refuse) return problem(route, server.refuse);
      const startsAt = String(body.startsAt);
      const lengthMinutes = Number(body.lengthMinutes);
      if (action === "cancel") {
        Object.assign(mine!, { status: "cancelled", cancelledBy: "me" });
        return route.fulfill({ json: mine });
      }
      if (server.taken.some((start) => Date.parse(start) === Date.parse(startsAt)))
        return problem(route, "slot-taken");
      if (action === "move") {
        Object.assign(mine!, { ...booking("00", startsAt, { lengthMinutes }), id: mine!.id });
        return route.fulfill({ json: mine });
      }
      const made = booking("99", startsAt, { lengthMinutes });
      server.bookings.push(made);
      return route.fulfill({ status: 201, json: made });
    },
  );
  return server;
}

const sheet = (page: Page, name: string) => page.locator(`dialog[data-sheet="${name}"]`);
const time = (page: Page, text: string) => page.getByRole("button", { name: new RegExp(`^${text} `) });
const day = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function opened(page: Page, name: string) {
  await expect(sheet(page, name)).toHaveAttribute("data-state", "open");
  // Let the sheet finish sliding up.
  await page.waitForTimeout(500);
}

async function expectAccessible(page: Page, name: string) {
  await expectLayoutOk(page, { within: `dialog[data-sheet="${name}"]` });
  const { violations } = await new AxeBuilder({ page }).include(`dialog[data-sheet="${name}"]`).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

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

  await day(page, "Friday 11 December").click();
  await expect(time(page, "19:00")).toBeDisabled();
  await expect(time(page, "19:00")).toContainText("Taken");
  await page.getByRole("radio", { name: "90 min" }).click();
  // An hour and a half from 18:00 runs into the taken hour.
  await expect(time(page, "18:00")).toBeDisabled();
  await expect(sheet(page, "court").getByRole("button", { name: "Pick a time" })).toBeDisabled();
  await expectAccessible(page, "court");

  await time(page, "17:00").click();
  await expect(time(page, "17:00")).toHaveAttribute("aria-pressed", "true");
  await expect(sheet(page, "court").getByText("Friday 11 Dec, 17:00-18:30")).toBeVisible();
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

test("says when a time was just taken and shows the ones still free", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL);
  await page.goto("/courts?sheet=court:enjoy");
  await opened(page, "court");
  await time(page, "19:00").click();
  server.taken.push("2026-12-10T17:00:00Z");
  await page.getByRole("button", { name: "Book for 130 RON" }).click();

  await expect(page.getByText("Someone just took that time. These are still free.")).toBeVisible();
  await expect(time(page, "19:00")).toBeDisabled();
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
