import { format, type Messages } from "@/i18n";
import type { components } from "@/lib/api/schema";

/** A town or commune of Romania (decision D5), as the API gives it. */
export type Place = components["schemas"]["Place"];

type Texts = Messages["place"];

/** The "Your place" sheet's name in the URL: `?sheet=place`. */
export const PLACE_SHEET = "place";

/** The shortest and longest text the place search takes (`q` of GET /api/v1/places). */
export const MIN_QUERY = 2;
export const MAX_QUERY = 60;
/** How many matches the list shows. */
export const MATCHES = 10;

/** Bucharest's county, as the places list names it. */
const BUCHAREST_COUNTY = "București";

/** "Cluj county", or "Bucharest" for Bucharest and Ilfov's own entry. */
export function countyName(county: string, t: Texts): string {
  return county === BUCHAREST_COUNTY ? t.bucharest : format(t.county, { county });
}

/**
 * The line under a match, so places with the same name can be told apart: its county, and the city it
 * belongs to when that is another place (Florești: "Cluj county, part of Cluj-Napoca").
 */
export function placeLine(place: Place, t: Texts): string {
  const county = countyName(place.county, t);
  return place.cityId === place.id ? county : format(t.partOf, { county, city: place.cityName });
}

/** Whether a typed text is one the place search takes. */
export function searchable(text: string): boolean {
  const query = text.trim();
  return query.length >= MIN_QUERY && query.length <= MAX_QUERY;
}

/**
 * A city's name for a `cityId`: the player's own place knows its city, the six cities of the seed are in
 * the reference data, and any other was looked up (`GET /api/v1/places/{cityId}`, decision D5: every city
 * id is also a place id). Null while it is not known.
 */
export function cityNameOf(
  cityId: string,
  {
    place,
    seed,
    looked,
  }: { place: Place | null | undefined; seed: Record<string, string>; looked: Record<string, string> },
): string | null {
  if (place && place.cityId === cityId) return place.cityName;
  return seed[cityId] ?? looked[cityId] ?? null;
}
