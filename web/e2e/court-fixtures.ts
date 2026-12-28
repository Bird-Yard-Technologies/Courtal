import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * Stands in for a venue's calendar, for booking a court in the app (COURTAL-276) and with a game (COURTAL-277): the
 * mock server only has fixed examples. One tennis court, open 08:00 to 22:00 at 130 RON an hour, on Thursday
 * 10 December 2026 at 15:00 in Cluj.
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

export const ENJOY = {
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
    courtCount: 5,
    coveredCourts: 3,
    surfaces: ["clay"],
    priceFromRon: 120,
    openingHours: {
      days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((weekday) => ({
        weekday,
        hours: [{ opensAt: "07:00", closesAt: "22:00" }],
      })),
    },
    about: "Dressing rooms and showers. Free parking.",
  },
};
const OTHER = { ...ENJOY, id: "porumb", name: "Tenis Club „Ciprian Porumb”", courtBooking: null };

export type Booking = {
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
  paid: boolean;
  status: "confirmed" | "cancelled";
  cancelledBy: "me" | "venue" | null;
  changeUntil: string;
  gameId: string | null;
};

export const booking = (id: string, startsAt: string, changes: Partial<Booking> = {}): Booking => {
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
    paid: false,
    status: "confirmed",
    cancelledBy: null,
    changeUntil: new Date(start - 4 * HOUR).toISOString(),
    gameId: null,
    ...changes,
  };
};

export type Server = {
  bookings: Booking[];
  taken: string[];
  posts: Record<string, unknown>[];
  alerts: Record<string, unknown>[];
  refuse: string | null;
};

export const problem = (route: Route, type: string, status = 409) =>
  route.fulfill({
    status,
    contentType: "application/problem+json",
    json: { type: `https://courtal.app/problems/${type}`, title: type, status },
  });

/** `taken` are starts in UTC that somebody else has, an hour each. */
export async function setUpCourts(
  page: Page,
  baseURL: string | undefined,
  bookings: Booking[] = [],
  taken: string[] = [],
) {
  const server: Server = { bookings, taken, posts: [], alerts: [], refuse: null };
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
  await page.route("**/api/v1/me/court-alerts**", (route) => {
    const request = route.request();
    if (request.method() === "GET") return route.fulfill({ json: server.alerts });
    if (request.method() === "DELETE") {
      server.alerts = server.alerts.filter((alert) => !request.url().endsWith(String(alert.id)));
      return route.fulfill({ status: 204 });
    }
    const body = request.postDataJSON() as { startsAt: string; lengthMinutes: number };
    server.posts.push(body);
    const alert = {
      ...body,
      id: "6c1e8b2d-4f7a-4a3c-9d5e-2b8f0c7a1e64",
      venueName: ENJOY.name,
      endsAt: new Date(Date.parse(body.startsAt) + body.lengthMinutes * 60_000).toISOString(),
    };
    server.alerts.push(alert);
    return route.fulfill({ status: 201, json: alert });
  });
  return server;
}

export const sheet = (page: Page, name: string) => page.locator(`dialog[data-sheet="${name}"]`);
export const time = (page: Page, text: string) => page.getByRole("button", { name: new RegExp(`^${text} `) });
export const day = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

export async function opened(page: Page, name: string) {
  await expect(sheet(page, name)).toHaveAttribute("data-state", "open");
  // Let the sheet finish sliding up.
  await page.waitForTimeout(500);
}

export async function expectAccessible(page: Page, name: string) {
  await expectLayoutOk(page, { within: `dialog[data-sheet="${name}"]` });
  const { violations } = await new AxeBuilder({ page }).include(`dialog[data-sheet="${name}"]`).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}
