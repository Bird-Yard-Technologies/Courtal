import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  allowedDeviceLocation,
  CITY_CENTRES,
  CITY_MAPS,
  cityAt,
  mapChoice,
  placement,
  toPixels,
} from "./map-centre";

const CLUJ = CITY_CENTRES.cluj;
const FLORESTI = { lat: 46.7466, lng: 23.4923 };

describe("the city maps", () => {
  it("have a drawing, light and dark, and a centre for every city in the seed", async () => {
    const seed = (await import("../../../../kit/data/seed.json")).default as { CITIES: { id: string }[] };
    const ids = seed.CITIES.map((city) => city.id).sort();
    expect(Object.keys(CITY_MAPS).sort()).toEqual(ids);
    expect(Object.keys(CITY_CENTRES).sort()).toEqual(ids);
    for (const id of ids) {
      for (const tone of ["light", "dark"]) {
        const svg = readFileSync(path.join(__dirname, "maps", `${id}-${tone}.svg`), "utf8");
        expect(svg).toContain(`viewBox="0 0 ${CITY_MAPS[id].width} ${CITY_MAPS[id].height}"`);
        expect(svg).toContain("© OpenStreetMap contributors");
      }
    }
  });

  it("each hold their city's centre", () => {
    for (const [id, centre] of Object.entries(CITY_CENTRES)) expect(cityAt(centre)).toBe(id);
  });

  it("place points as the web's map tiles do", () => {
    // The tile 0/0/0 is 256 pixels: its middle is the equator at Greenwich.
    expect(toPixels({ lat: 0, lng: 0 }, 0)).toEqual({ x: 128, y: 128 });
    expect(toPixels({ lat: 0, lng: 90 }, 1)).toEqual({ x: 384, y: 256 });
  });
});

describe("the map's choice", () => {
  it("is the device first, when it is in or near a drawing (Florești, beyond Cluj-Napoca's edge)", () => {
    expect(mapChoice({ device: FLORESTI, account: CITY_CENTRES.bv, cityId: "bv" })).toEqual({
      cityId: "cluj",
      point: FLORESTI,
    });
  });

  it("is the account's location without the device, or when the device is outside every drawing", () => {
    const sea = { lat: 43.5, lng: 29.5 };
    expect(mapChoice({ device: sea, account: CITY_CENTRES.bv, cityId: "cluj" })).toEqual({
      cityId: "bv",
      point: CITY_CENTRES.bv,
    });
  });

  it("is the player's city without a location, and Cluj-Napoca for a city it has no drawing of", () => {
    expect(mapChoice({ cityId: "iasi" })).toEqual({ cityId: "iasi", point: CITY_CENTRES.iasi });
    expect(mapChoice({ cityId: "oradea" })).toEqual({ cityId: "cluj", point: CLUJ });
    expect(mapChoice({})).toEqual({ cityId: "cluj", point: CLUJ });
  });
});

describe("the map's placement", () => {
  const map = CITY_MAPS.cluj;

  it("puts the point in the middle of the screen", () => {
    const screen = { width: 390, height: 844 };
    const place = placement(map, CLUJ, screen);
    const { x, y } = toPixels(CLUJ, map.zoom);
    expect(place.width).toBe(map.width);
    expect(Math.abs(place.left + (x - map.x) - screen.width / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(place.top + (y - map.y) - screen.height / 2)).toBeLessThanOrEqual(1);
  });

  it("stops at the drawing's edge, so it still covers the screen", () => {
    const corner = { lat: 46.84, lng: 23.52 };
    const screen = { width: 1440, height: 900 };
    const place = placement(map, corner, screen);
    expect(place.left).toBeLessThanOrEqual(0);
    expect(place.top).toBeLessThanOrEqual(0);
    expect(place.left + place.width).toBeGreaterThanOrEqual(screen.width);
    expect(place.top + place.height).toBeGreaterThanOrEqual(screen.height);
  });

  it("is enlarged on a screen bigger than the drawing", () => {
    const screen = { width: 5120, height: 2880 };
    const place = placement(map, CLUJ, screen);
    expect(place.width).toBeGreaterThanOrEqual(screen.width);
    expect(place.height).toBeGreaterThanOrEqual(screen.height);
    expect(place.left).toBeLessThanOrEqual(0);
  });
});

describe("the device's location", () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubNavigator(state: string, position?: { latitude: number; longitude: number }) {
    const getCurrentPosition = vi.fn((done: PositionCallback, fail: PositionErrorCallback) =>
      position ? done({ coords: position } as GeolocationPosition) : fail({} as GeolocationPositionError),
    );
    vi.stubGlobal("navigator", {
      permissions: { query: vi.fn(async () => ({ state })) },
      geolocation: { getCurrentPosition },
    });
    return getCurrentPosition;
  }

  it("is read only when the browser already allows it", async () => {
    const ask = stubNavigator("granted", { latitude: 46.7, longitude: 23.5 });
    await expect(allowedDeviceLocation()).resolves.toEqual({ lat: 46.7, lng: 23.5 });
    expect(ask).toHaveBeenCalledOnce();
  });

  it("is never asked for: no question when the browser would ask or has refused", async () => {
    for (const state of ["prompt", "denied"]) {
      const ask = stubNavigator(state, { latitude: 46.7, longitude: 23.5 });
      await expect(allowedDeviceLocation()).resolves.toBeNull();
      expect(ask).not.toHaveBeenCalled();
    }
  });

  it("is null when the device cannot say", async () => {
    stubNavigator("granted");
    await expect(allowedDeviceLocation()).resolves.toBeNull();
  });
});
