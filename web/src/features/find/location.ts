"use client";

/** Where the device is, as the API takes it. */
export type Place = { lat: number; lng: number };

/** How long to wait for the device: a phone outdoors answers in a second or two, a blocked site at once. */
const WAIT_MS = 10_000;

/**
 * Asks the browser for the device's location, for measuring the distance to a game (decision D7).
 * - It is asked for every time Find a match opens, and a refusal is never remembered here: the browser
 *   decides whether to show its question again.
 * - The answer is `null` when the player refuses, when the browser has blocked the site and so asks
 *   nothing, when the device has no location, or when it takes too long. Games then match on the city.
 * - Never an error: a request can be sent either way.
 */
export function askLocation(wait = WAIT_MS): Promise<Place | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    // Some browsers never answer when the question is left open: stop waiting by ourselves.
    const timer = setTimeout(() => resolve(null), wait + 1000);
    const done = (place: Place | null) => {
      clearTimeout(timer);
      resolve(place);
    };
    try {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude: lat, longitude: lng } = position.coords;
          done(Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null);
        },
        () => done(null),
        // A rough place is enough for 3, 5 or 10 km, and comes faster than GPS.
        { enableHighAccuracy: false, timeout: wait, maximumAge: 60_000 },
      );
    } catch {
      done(null);
    }
  });
}
