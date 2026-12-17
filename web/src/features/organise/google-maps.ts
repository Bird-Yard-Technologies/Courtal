/*
 * Google's map for the venue step of Organise (COURTAL-130, decision D25).
 *
 * - **Off without a key.** `NEXT_PUBLIC_GOOGLE_MAPS_KEY` is the Maps JavaScript API key from Google Cloud.
 *   It is public by nature: every browser sees it, which is why it is restricted to the website's address
 *   and capped in Google Cloud. Without it there is no map and Google is never contacted.
 * - **Counted first.** Each person gets a number of map loads per day. `POST /api/v1/me/map-loads` is asked
 *   before Google's script or a new map is loaded, and the map is loaded only when it answers 200.
 * - **One map per page.** The map is made once and moved to wherever it is shown next, so opening the
 *   sheet again does not count another load.
 * - **No fonts from Google.** The website serves its own font (AGENTS.md, section 4). Google's script adds
 *   a stylesheet from fonts.googleapis.com to the page; that is stopped here.
 */

import { browserApi, csrfHeaders } from "@/lib/api/browser";

/** The Maps JavaScript API key. Public: every browser sees it. Empty when it is not set. */
export const MAPS_KEY = (process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ?? "").trim();

export const MAPS_SCRIPT = "https://maps.googleapis.com/maps/api/js";

/** How long to wait for Google's script before going on without the map. */
const LOAD_TIMEOUT_MS = 10_000;

export type LatLng = { lat: number; lng: number };

/** The few parts of the Maps JavaScript API the venue map uses. */
export type GoogleMap = {
  setCenter(point: LatLng): void;
  panTo(point: LatLng): void;
  setZoom(zoom: number): void;
  getZoom(): number | undefined;
  fitBounds(bounds: GoogleBounds, padding?: number): void;
  /** The area on screen; undefined until the map has drawn once. */
  getBounds(): { toJSON(): MapArea } | undefined;
  /** `idle`: the map has stopped moving. */
  addListener(event: "idle", handler: () => void): { remove(): void };
};
/** An area of the map, by its edges in degrees. */
export type MapArea = { south: number; west: number; north: number; east: number };
export type GoogleMarker = {
  setMap(map: GoogleMap | null): void;
  addListener(event: "click", handler: () => void): unknown;
};
type GoogleBounds = { extend(point: LatLng): void };
export type GoogleMaps = {
  Map: new (element: HTMLElement, options: Record<string, unknown>) => GoogleMap;
  Marker: new (options: { map: GoogleMap; position: LatLng; title: string }) => GoogleMarker;
  LatLngBounds: new () => GoogleBounds;
};

type MapsWindow = {
  google?: { maps?: Partial<GoogleMaps> };
  __courtalMapsReady?: () => void;
  gm_authFailure?: () => void;
};

const GOOGLE_FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;

let fontsKeptOut = false;

/**
 * Stops stylesheets from Google Fonts being added to the page's head, which is how Google's map script
 * asks for Roboto. There is no setting for this in the Maps JavaScript API. Nothing else on the website
 * loads from those addresses.
 */
function keepGoogleFontsOut() {
  if (fontsKeptOut) return;
  fontsKeptOut = true;
  const fromGoogleFonts = (node: Node) =>
    (node instanceof HTMLLinkElement && GOOGLE_FONTS.test(node.href)) ||
    (node instanceof HTMLStyleElement && /fonts\.(googleapis|gstatic)\.com/.test(node.textContent ?? ""));
  const head = document.head;
  const appendChild = head.appendChild;
  const insertBefore = head.insertBefore;
  head.appendChild = function <T extends Node>(this: HTMLHeadElement, node: T): T {
    return fromGoogleFonts(node) ? node : (appendChild.call(this, node) as T);
  };
  head.insertBefore = function <T extends Node>(this: HTMLHeadElement, node: T, before: Node | null): T {
    return fromGoogleFonts(node) ? node : (insertBefore.call(this, node, before) as T);
  };
}

let script: Promise<GoogleMaps> | undefined;

/** Loads Google's map script, once per page. */
function loadScript(language: string): Promise<GoogleMaps> {
  script ??= new Promise<GoogleMaps>((resolve, reject) => {
    keepGoogleFontsOut();
    const w = window as unknown as MapsWindow;
    const timer = window.setTimeout(
      () => reject(new Error("Google's map script took too long")),
      LOAD_TIMEOUT_MS,
    );
    w.__courtalMapsReady = () => {
      window.clearTimeout(timer);
      const maps = w.google?.maps;
      if (maps?.Map && maps.Marker && maps.LatLngBounds) resolve(maps as GoogleMaps);
      else reject(new Error("Google's map script has no map"));
    };
    const element = document.createElement("script");
    const query = new URLSearchParams({
      key: MAPS_KEY,
      v: "weekly",
      loading: "async",
      callback: "__courtalMapsReady",
      language,
      region: "RO",
    });
    element.src = `${MAPS_SCRIPT}?${query}`;
    element.async = true;
    element.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error("Google's map script did not load"));
    };
    document.head.appendChild(element);
  });
  return script;
}

/** The map everyone on this page shares, in an element that is moved to where the map is shown. */
export type SharedMap = {
  element: HTMLDivElement;
  map: GoogleMap;
  maps: GoogleMaps;
  /** The pins on the map now, by venue, to take off when the venues change. */
  markers: Map<string, GoogleMarker>;
};

/** `limit`: today's map loads are used up. `failed`: Google or the backend could not be reached. */
export type MapAnswer = SharedMap | "limit" | "failed";

let shared: Promise<MapAnswer> | undefined;
/** When the daily limit was reached: the time, in ms, at which it is worth asking again. */
let limitUntil = 0;
const refusals = new Set<() => void>();

/** Calls `handler` if Google refuses the key after the map was made. Returns how to stop listening. */
export function onMapRefused(handler: () => void): () => void {
  refusals.add(handler);
  return () => refusals.delete(handler);
}

async function makeMap(language: string, centre: LatLng): Promise<MapAnswer> {
  const api = browserApi();
  const { data, response } = await api.POST("/api/v1/me/map-loads", { headers: await csrfHeaders(api) });
  if (!data) {
    if (response.status !== 429) return "failed";
    const seconds = Number(response.headers.get("Retry-After"));
    // Without the header, ask again after an hour.
    limitUntil = Date.now() + (Number.isFinite(seconds) && seconds > 0 ? seconds : 3600) * 1000;
    return "limit";
  }
  const maps = await loadScript(language);
  (window as unknown as MapsWindow).gm_authFailure = () => {
    shared = Promise.resolve("failed");
    for (const handler of refusals) handler();
  };
  const element = document.createElement("div");
  element.style.width = "100%";
  element.style.height = "100%";
  const map = new maps.Map(element, {
    center: centre,
    zoom: 12,
    // Only the map and its pins: Google's own buttons are smaller than a tap target, and a pinch, a
    // drag with two fingers or the keyboard still moves and zooms it.
    disableDefaultUI: true,
    clickableIcons: false,
    // One finger scrolls the sheet, two move the map.
    gestureHandling: "cooperative",
  });
  return { element, map, maps, markers: new Map() };
}

/**
 * The shared map, made on the first call: the backend counts the load, then Google's script is loaded.
 * Later calls get the same map without another load. A failure is tried again on the next call, and a
 * reached limit once it has passed.
 */
export function sharedMap(language: string, centre: LatLng): Promise<MapAnswer> {
  if (limitUntil > Date.now()) return Promise.resolve("limit");
  if (!shared) {
    const attempt: Promise<MapAnswer> = makeMap(language, centre).catch((): MapAnswer => "failed");
    shared = attempt;
    void attempt.then((answer) => {
      if (typeof answer === "string" && shared === attempt) shared = undefined;
    });
  }
  return shared;
}

const ZOOM_ON_ONE_PIN = 14;

/**
 * Puts a pin on the map for each place. Pins already there stay, so nothing flickers while the map moves; the
 * others go. A tap on a pin calls `onPick` with its place.
 */
export function showPins<P extends { id: string; name: string; location: LatLng }>(
  shared: SharedMap,
  pins: readonly P[],
  onPick: (pin: P) => void,
) {
  const wanted = new Set(pins.map((pin) => pin.id));
  for (const [id, marker] of shared.markers) {
    if (wanted.has(id)) continue;
    marker.setMap(null);
    shared.markers.delete(id);
  }
  for (const pin of pins) {
    if (shared.markers.has(pin.id)) continue;
    const marker = new shared.maps.Marker({ map: shared.map, position: pin.location, title: pin.name });
    marker.addListener("click", () => onPick(pin));
    shared.markers.set(pin.id, marker);
  }
}

/** Takes every pin off the map, as when it moves to another sheet, whose pins answer to that sheet. */
export function clearPins(shared: SharedMap) {
  for (const marker of shared.markers.values()) marker.setMap(null);
  shared.markers.clear();
}

/** Moves the map so that every place is in view. */
export function fitTo(shared: SharedMap, points: readonly LatLng[]) {
  if (points.length === 1) {
    shared.map.setCenter(points[0]);
    shared.map.setZoom(ZOOM_ON_ONE_PIN);
  } else if (points.length > 1) {
    const bounds = new shared.maps.LatLngBounds();
    for (const point of points) bounds.extend(point);
    shared.map.fitBounds(bounds, 28);
  }
}
