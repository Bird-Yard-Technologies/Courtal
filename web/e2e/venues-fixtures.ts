import type { Page, Route } from "@playwright/test";

/*
 * Stands in for GET /api/v1/venues, for the venue search and the venue map in Organise (COURTAL-130). The
 * mock server always answers with its one example venue; this answers as the API does: only the venues of
 * the city and the sport, and with `q` only those whose name or short name has it, whatever the case and
 * the accents, sorted by name.
 */

export type FakeVenue = {
  id: string;
  cityId: string;
  name: string;
  shortName: string;
  sportIds: string[];
  /** From the seed (OpenStreetMap), or null for a venue with no map location. */
  location: { lat: number; lng: number } | null;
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

/** Lower case, without accents: "Făget" is "faget". */
const fold = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export type VenuesServer = {
  venues: FakeVenue[];
  /** The query of every request, in order. */
  queries: URLSearchParams[];
};

export async function setUpVenues(page: Page, venues: FakeVenue[] = VENUES): Promise<VenuesServer> {
  const server: VenuesServer = { venues, queries: [] };
  await page.route("**/api/v1/venues?*", (route: Route) => {
    const query = new URL(route.request().url()).searchParams;
    server.queries.push(query);
    const cityId = query.get("cityId") ?? "cluj";
    const sportId = query.get("sportId") ?? "all";
    const q = fold((query.get("q") ?? "").trim());
    const items = server.venues
      .filter((v) => v.cityId === cityId && (sportId === "all" || v.sportIds.includes(sportId)))
      .filter((v) => !q || fold(v.name).includes(q) || fold(v.shortName).includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, "ro"))
      .map((v) => ({
        ...v,
        bookingMethod: "phone",
        bookingNote: "By phone",
        address: null,
        bookingUrl: null,
        phone: null,
        photos: [],
      }));
    return route.fulfill({ json: { items } });
  });
  return server;
}

/** Types into the venue search of an open Organise or Edit game sheet and chooses a suggestion. */
export async function chooseVenue(page: Page, sheet: string, typed: string, name: string) {
  const field = page.locator(sheet).getByRole("combobox", { name: "Venue" });
  await field.fill(typed);
  await page.locator(sheet).getByRole("option", { name, exact: true }).click();
  await field.evaluate((input, value) => {
    if ((input as HTMLInputElement).value !== value)
      throw new Error(`The venue field holds "${(input as HTMLInputElement).value}"`);
  }, name);
}
