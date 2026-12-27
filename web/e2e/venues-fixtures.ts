import type { Page, Route } from "@playwright/test";

/*
 * Stands in for the venues API, for the Courts tab and the venue search and map in Organise (COURTAL-130 and
 * 141). The mock server always answers with its one example venue; this answers as the API does: the venues
 * of the city, or of the whole country with `cityId=all`, that host the sport, and with `q` only those whose
 * name or short name has it, whatever the case and the accents; by name or by distance, a page at a time.
 * GET /api/v1/venue-pins gives the venues of an area.
 */

export type FakeVenue = {
  id: string;
  cityId: string;
  name: string;
  shortName: string;
  sportIds: string[];
  /** From the seed (OpenStreetMap), or null for a venue with no map location. */
  location: { lat: number; lng: number } | null;
  /** The town it is in, for a venue outside Cluj-Napoca. */
  place?: { id: string; name: string; kind: string; county: string; cityId: string; cityName: string };
};

const venue = (
  id: string,
  name: string,
  shortName: string,
  sportIds: string[],
  location: FakeVenue["location"],
): FakeVenue => ({ id, cityId: "cluj", name, shortName, sportIds, location });

/** Eight of the seed's venues in Cluj-Napoca. Best Tenis Club has no map location, as in the seed. */
export const VENUES: FakeVenue[] = [
  venue("unirea", "Baza Sportivă Unirea", "Unirea", ["tennis", "football"], {
    lat: 46.749411,
    lng: 23.54112,
  }),
  venue("besttenis", "Best Tenis Club", "Best Tenis", ["tennis"], null),
  venue("casapadel", "Casa de Padel", "Casa de Padel", ["padel"], { lat: 46.750989, lng: 23.593789 }),
  venue("enjoy", "Clubul de Tenis „Enjoy”", "Enjoy", ["tennis"], { lat: 46.770424, lng: 23.631182 }),
  venue("cmc", "CMC, teren sintetic", "CMC", ["football"], { lat: 46.775754, lng: 23.576902 }),
  venue("faget", "Făget Sport Arena", "Făget Sport Arena", ["football"], { lat: 46.722162, lng: 23.572594 }),
  venue("porumb", "Tenis Club „Ciprian Porumb”", "Ciprian Porumb", ["tennis"], {
    lat: 46.775633,
    lng: 23.577303,
  }),
  venue("clujana", "Terenuri tenis Clujana", "Clujana", ["tennis"], { lat: 46.789972, lng: 23.611365 }),
];

/** Made-up venues in Brașov, for the tests of the whole country: the team's national list is not in yet. */
export const BRASOV_VENUES: FakeVenue[] = (
  [
    ["tampa", "Tenis Club Tâmpa", "Tâmpa", ["tennis"], { lat: 45.6372, lng: 25.5921 }],
    ["racadau", "Baza Sportivă Răcădău", "Răcădău", [], { lat: 45.6301, lng: 25.6135 }],
  ] as const
).map(([id, name, shortName, sportIds, location]) => ({
  ...venue(id, name, shortName, [...sportIds], location),
  cityId: "bv",
  place: {
    id: "bv",
    name: "Brașov",
    kind: "municipality",
    county: "Brașov",
    cityId: "bv",
    cityName: "Brașov",
  },
}));

/** Lower case, without accents: "Făget" is "faget". */
const fold = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export type VenuesServer = {
  venues: FakeVenue[];
  /** The query of every request, in order. */
  queries: URLSearchParams[];
  /** The query of every request for an area's pins, in order. */
  areas: URLSearchParams[];
  /** Answers the pins with this status, as a backend that does not serve them yet (501). */
  failPins?: number;
  /** Says that the area holds more venues than the pins. */
  truncated?: boolean;
  /** Where the player is, for `sort=distance`; without it the API falls back to the names. */
  near?: { lat: number; lng: number };
};

const full = (v: FakeVenue, near?: { lat: number; lng: number }) => ({
  place: null,
  ...v,
  locationSource: v.location ? "openstreetmap" : null,
  // Close enough for a test: 111 km a degree north, 77 km a degree east at this latitude.
  distanceKm:
    near && v.location
      ? Math.round(Math.hypot((v.location.lat - near.lat) * 111, (v.location.lng - near.lng) * 77) * 10) / 10
      : null,
  bookingMethod: "phone",
  bookingNote: "By phone",
  address: null,
  bookingUrl: null,
  phone: null,
  photos: [],
  courtBooking: null,
});

export async function setUpVenues(page: Page, venues: FakeVenue[] = VENUES): Promise<VenuesServer> {
  const server: VenuesServer = { venues, queries: [], areas: [] };
  await page.route("**/api/v1/venues?*", (route: Route) => {
    const query = new URL(route.request().url()).searchParams;
    server.queries.push(query);
    const cityId = query.get("cityId") ?? "cluj";
    const sportId = query.get("sportId") ?? "all";
    const q = fold((query.get("q") ?? "").trim());
    const near = query.get("sort") === "distance" ? server.near : undefined;
    const all = server.venues
      .filter((v) => cityId === "all" || v.cityId === cityId)
      .filter((v) => sportId === "all" || v.sportIds.includes(sportId))
      .filter((v) => !q || fold(v.name).includes(q) || fold(v.shortName).includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, "ro"))
      .map((v) => full(v, near));
    if (near) all.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
    const from = Number(query.get("cursor") ?? 0);
    const to = from + Number(query.get("limit") ?? 20);
    return route.fulfill({
      json: {
        items: all.slice(from, to),
        nextCursor: to < all.length ? String(to) : null,
        total: all.length,
      },
    });
  });
  await page.route(/\/api\/v1\/venues\/[^/?]+$/, (route: Route) => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split("/").pop()!);
    const found = server.venues.find((v) => v.id === id);
    return found
      ? route.fulfill({ json: full(found) })
      : route.fulfill({ status: 404, json: { status: 404, title: "Venue not found" } });
  });
  await page.route("**/api/v1/venue-pins?*", (route: Route) => {
    const query = new URL(route.request().url()).searchParams;
    server.areas.push(query);
    if (server.failPins) return route.fulfill({ status: server.failPins, json: { status: server.failPins } });
    const edge = (name: string) => Number(query.get(name));
    const sportId = query.get("sportId") ?? "all";
    const items = server.venues
      .filter((v) => sportId === "all" || v.sportIds.includes(sportId))
      .flatMap(({ id, shortName, sportIds, location }) =>
        location &&
        location.lat >= edge("south") &&
        location.lat <= edge("north") &&
        location.lng >= edge("west") &&
        location.lng <= edge("east")
          ? [{ id, shortName, sportIds, bookingMethod: "phone", location, locationSource: "openstreetmap" }]
          : [],
      );
    return route.fulfill({ json: { items, truncated: server.truncated ?? false } });
  });
  return server;
}

/** Types into the venue search of an open Organise or Edit game sheet and chooses a suggestion. */
export async function chooseVenue(page: Page, sheet: string, typed: string, name: string) {
  const field = page.locator(sheet).getByRole("combobox", { name: "Venue" });
  await field.fill(typed);
  // Each suggestion has its city under the name.
  await page.locator(sheet).getByRole("option").filter({ hasText: name }).first().click();
  await field.evaluate((input, value) => {
    if ((input as HTMLInputElement).value !== value)
      throw new Error(`The venue field holds "${(input as HTMLInputElement).value}"`);
  }, name);
}
