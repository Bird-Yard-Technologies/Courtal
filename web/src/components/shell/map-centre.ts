/*
 * Which city's map goes behind Welcome and Home, and where it sits on the screen (COURTAL-259).
 *
 * The maps are our own drawings of OpenStreetMap's data around each city in the seed
 * (scripts/generate-city-maps.mjs). The page centres one on the player: on the device's location when the
 * browser already allows it (never asking), else on the location kept on the account, when either is in or near
 * a drawing; else on the player's city; else on Cluj-Napoca. Nothing leaves the browser for this.
 */

import drawings from "./city-maps.json";

export type Point = { lat: number; lng: number };

/** Where a drawing lies, in pixels at its zoom as the web's map tiles count them. */
export type CityMap = { zoom: number; x: number; y: number; width: number; height: number };

export const CITY_MAPS: Record<string, CityMap> = drawings;

/** The centres of the seed's cities (kit/data/seed.json, CITIES), from OpenStreetMap. */
export const CITY_CENTRES: Record<string, Point> = {
  cluj: { lat: 46.7712, lng: 23.6236 },
  buc: { lat: 44.4268, lng: 26.1025 },
  bv: { lat: 45.6427, lng: 25.5887 },
  tm: { lat: 45.7489, lng: 21.2087 },
  iasi: { lat: 47.1585, lng: 27.6014 },
  bm: { lat: 47.6567, lng: 23.585 },
};

/** A point in pixels at a zoom, as the web's map tiles (Web Mercator) place it. */
export function toPixels(point: Point, zoom: number): { x: number; y: number } {
  const scale = 256 * 2 ** zoom;
  const sin = Math.sin((point.lat * Math.PI) / 180);
  return {
    x: ((point.lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}

/**
 * How far outside a drawing a point still belongs to its city, in its pixels: about 6.5 km, so Florești or
 * Apahida (decision D25) show Cluj-Napoca's drawing from its nearest edge.
 */
const NEARBY_PX = 1000;

/** The city whose drawing holds this point, or is near it, if any. */
export function cityAt(point: Point): string | null {
  for (const [cityId, map] of Object.entries(CITY_MAPS)) {
    const { x, y } = toPixels(point, map.zoom);
    const inside = (value: number, start: number, size: number) =>
      value >= start - NEARBY_PX && value <= start + size + NEARBY_PX;
    if (inside(x, map.x, map.width) && inside(y, map.y, map.height)) return cityId;
  }
  return null;
}

/** The drawing to show and the point to centre it on, from what is known, best first. */
export function mapChoice(known: { device?: Point | null; account?: Point | null; cityId?: string | null }): {
  cityId: string;
  point: Point;
} {
  for (const point of [known.device, known.account]) {
    const cityId = point ? cityAt(point) : null;
    if (point && cityId) return { cityId, point };
  }
  const cityId =
    known.cityId && CITY_MAPS[known.cityId] && CITY_CENTRES[known.cityId] ? known.cityId : "cluj";
  return { cityId, point: CITY_CENTRES[cityId] };
}

/**
 * Where the drawing goes on a screen of this size: the point in the middle, as far as the drawing reaches, and
 * enlarged when the screen is bigger than the drawing, so it always covers the screen.
 */
export function placement(
  map: CityMap,
  point: Point,
  screen: { width: number; height: number },
): { left: number; top: number; width: number; height: number } {
  const scale = Math.max(1, screen.width / map.width, screen.height / map.height);
  const width = map.width * scale;
  const height = map.height * scale;
  const { x, y } = toPixels(point, map.zoom);
  const clamp = (value: number, lowest: number) => Math.round(Math.min(0, Math.max(lowest, value)));
  return {
    left: clamp(screen.width / 2 - (x - map.x) * scale, screen.width - width),
    top: clamp(screen.height / 2 - (y - map.y) * scale, screen.height - height),
    width: Math.round(width),
    height: Math.round(height),
  };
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
