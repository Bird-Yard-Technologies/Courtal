/*
 * Where the map behind Welcome and Home is centred (COURTAL-259), and its address at Google's Maps Embed API.
 *
 * The centre is, in this order: the device's location when the browser already allows it (never asking), the
 * location kept on the account, the player's city, then Cluj-Napoca. A location is rounded to two decimals,
 * about a kilometre, before it goes to Google: the map only needs the neighbourhood.
 */

export type Point = { lat: number; lng: number };

/** The centres of the seed's cities (kit/data/seed.json, CITIES), from OpenStreetMap. */
export const CITY_CENTRES: Record<string, Point> = {
  cluj: { lat: 46.7712, lng: 23.6236 },
  buc: { lat: 44.4268, lng: 26.1025 },
  bv: { lat: 45.6427, lng: 25.5887 },
  tm: { lat: 45.7489, lng: 21.2087 },
  iasi: { lat: 47.1585, lng: 27.6014 },
  bm: { lat: 47.6567, lng: 23.585 },
};

/** How close the map is: a neighbourhood around a location, the whole city otherwise. */
export const LOCATION_ZOOM = 15;
export const CITY_ZOOM = 13;

/** A point rounded to about a kilometre. */
export function rounded(point: Point): Point {
  return { lat: Math.round(point.lat * 100) / 100, lng: Math.round(point.lng * 100) / 100 };
}

/** The centre and zoom from what is known, best first. */
export function mapCentre(known: { device?: Point | null; account?: Point | null; cityId?: string | null }): {
  centre: Point;
  zoom: number;
} {
  const located = known.device ?? known.account;
  if (located) return { centre: rounded(located), zoom: LOCATION_ZOOM };
  return { centre: CITY_CENTRES[known.cityId ?? ""] ?? CITY_CENTRES.cluj, zoom: CITY_ZOOM };
}

/** The map's address at the Maps Embed API: its "view" mode, which shows the map and no marker. */
export function embedUrl(options: {
  key: string;
  centre: Point;
  zoom: number;
  mapType: "roadmap" | "satellite";
  language: string;
}): string {
  const query = new URLSearchParams({
    key: options.key,
    center: `${options.centre.lat},${options.centre.lng}`,
    zoom: String(options.zoom),
    maptype: options.mapType,
    language: options.language,
    region: "RO",
  });
  return `https://www.google.com/maps/embed/v1/view?${query}`;
}

/**
 * The device's location, only when the browser already allows Courtal to have it: it never shows the
 * browser's question. `null` otherwise, or when the device takes more than a few seconds.
 */
export async function allowedDeviceLocation(wait = 3000): Promise<Point | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation || !navigator.permissions) return null;
  try {
    const permission = await navigator.permissions.query({ name: "geolocation" });
    if (permission.state !== "granted") return null;
  } catch {
    return null;
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), wait + 500);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        clearTimeout(timer);
        resolve(Number.isFinite(coords.latitude) ? { lat: coords.latitude, lng: coords.longitude } : null);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
      // A rough place is enough for a background, and a recent one saves the device a fix.
      { enableHighAccuracy: false, timeout: wait, maximumAge: 10 * 60_000 },
    );
  });
}
