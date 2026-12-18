import { afterEach, describe, expect, it, vi } from "vitest";

import {
  allowedDeviceLocation,
  CITY_CENTRES,
  CITY_ZOOM,
  embedUrl,
  LOCATION_ZOOM,
  mapCentre,
  rounded,
} from "./map-centre";

describe("the map's centre", () => {
  it("is the device first, rounded to about a kilometre", () => {
    expect(
      mapCentre({ device: { lat: 46.75913, lng: 23.54772 }, account: { lat: 1, lng: 2 }, cityId: "bv" }),
    ).toEqual({ centre: { lat: 46.76, lng: 23.55 }, zoom: LOCATION_ZOOM });
  });

  it("is the account's location without the device", () => {
    expect(mapCentre({ device: null, account: { lat: 46.78451, lng: 23.61802 }, cityId: "bv" })).toEqual({
      centre: { lat: 46.78, lng: 23.62 },
      zoom: LOCATION_ZOOM,
    });
  });

  it("is the player's city without a location, and Cluj-Napoca for a city it does not know", () => {
    expect(mapCentre({ cityId: "bv" })).toEqual({ centre: CITY_CENTRES.bv, zoom: CITY_ZOOM });
    expect(mapCentre({ cityId: "somewhere" })).toEqual({ centre: CITY_CENTRES.cluj, zoom: CITY_ZOOM });
    expect(mapCentre({})).toEqual({ centre: CITY_CENTRES.cluj, zoom: CITY_ZOOM });
  });

  it("has a centre for every city in the seed", async () => {
    const seed = (await import("../../../../kit/data/seed.json")).default as { CITIES: { id: string }[] };
    expect(Object.keys(CITY_CENTRES).sort()).toEqual(seed.CITIES.map((city) => city.id).sort());
  });

  it("rounds negative coordinates too", () => {
    expect(rounded({ lat: -12.3456, lng: -0.004 })).toEqual({ lat: -12.35, lng: -0 });
  });
});

describe("the map's address", () => {
  it("is the Embed API's view, with no marker, in the page's language", () => {
    const url = new URL(
      embedUrl({
        key: "k",
        centre: { lat: 46.77, lng: 23.62 },
        zoom: 15,
        mapType: "roadmap",
        language: "ro",
      }),
    );
    expect(url.origin + url.pathname).toBe("https://www.google.com/maps/embed/v1/view");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      key: "k",
      center: "46.77,23.62",
      zoom: "15",
      maptype: "roadmap",
      language: "ro",
      region: "RO",
    });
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
