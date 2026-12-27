import type { Page, Route } from "@playwright/test";

/*
 * Where the device is, for Find a match (COURTAL-262, decision D7). The test browsers refuse the location
 * unless a test shares it. The tests play the backend's place endpoints: which city a location is in, and
 * the search.
 */

export const IN_CLUJ = { latitude: 46.7712, longitude: 23.6236 };
export const IN_BRASOV = { latitude: 45.6427, longitude: 25.5887 };

const place = (id: string, name: string, county: string) => ({
  id,
  name,
  kind: "municipality",
  county,
  cityId: id,
  cityName: name,
});
const PLACES = [place("cluj", "Cluj-Napoca", "Cluj"), place("bv", "Brașov", "Brașov")];

/** Answers the place search and "which place is this location in". Returns what was saved as the player's place. */
export async function setUpPlaces(page: Page) {
  const saved: unknown[] = [];
  await page.route("**/api/v1/places/locate", (route: Route) => {
    const { lat } = route.request().postDataJSON() as { lat: number };
    return route.fulfill({ json: PLACES[lat > 46 ? 0 : 1] });
  });
  await page.route(/\/api\/v1\/places\?/, (route: Route) => route.fulfill({ json: { items: PLACES } }));
  await page.route("**/api/v1/me/place", (route: Route) => {
    saved.push(route.request().postDataJSON());
    return route.fulfill({ status: 500 });
  });
  return saved;
}

/** Shares the device's location with the site, as a player who allowed it. */
export async function shareLocation(page: Page, at: { latitude: number; longitude: number }) {
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation(at);
  return setUpPlaces(page);
}
