import { describe, expect, it } from "vitest";

import { CITY_CENTRES, toPixels } from "./map-centre";
import { DRAW_ZOOM, kindOf, TILE_PX, TILE_ZOOM, tilesFor } from "./map-tiles";

describe("the tiles under the screen", () => {
  it("are drawn four times larger, at the drawings' scale", () => {
    expect(TILE_PX).toBe(1024);
    expect(DRAW_ZOOM - TILE_ZOOM).toBe(2);
  });

  it("put the point in the middle of the screen", () => {
    const screen = { width: 390, height: 844 };
    const { origin } = tilesFor(CITY_CENTRES.cluj, screen);
    const centre = toPixels(CITY_CENTRES.cluj, DRAW_ZOOM);
    expect(Math.abs(origin.x + screen.width / 2 - centre.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(origin.y + screen.height / 2 - centre.y)).toBeLessThanOrEqual(1);
  });

  it("are every tile the screen touches, and no other", () => {
    for (const screen of [
      { width: 360, height: 800 },
      { width: 430, height: 932 },
      { width: 1440, height: 900 },
      { width: 2560, height: 1440 },
    ]) {
      const { origin, tiles } = tilesFor({ lat: 45.7983, lng: 24.1256 }, screen);
      const xs = [...new Set(tiles.map((tile) => tile.x))];
      const ys = [...new Set(tiles.map((tile) => tile.y))];
      expect(tiles).toHaveLength(xs.length * ys.length);
      // The first and last tiles reach the screen's edges, and each lies at least partly on it.
      expect(Math.min(...xs) * TILE_PX).toBeLessThanOrEqual(origin.x);
      expect((Math.max(...xs) + 1) * TILE_PX).toBeGreaterThanOrEqual(origin.x + screen.width);
      expect(Math.min(...ys) * TILE_PX).toBeLessThanOrEqual(origin.y);
      expect((Math.max(...ys) + 1) * TILE_PX).toBeGreaterThanOrEqual(origin.y + screen.height);
      for (const x of xs) expect(x * TILE_PX).toBeLessThan(origin.x + screen.width);
      for (const y of ys) expect(y * TILE_PX).toBeLessThan(origin.y + screen.height);
    }
    // A phone needs at most four, a laptop at most six.
    expect(tilesFor(CITY_CENTRES.cluj, { width: 430, height: 932 }).tiles.length).toBeLessThanOrEqual(4);
    expect(tilesFor(CITY_CENTRES.cluj, { width: 1440, height: 900 }).tiles.length).toBeLessThanOrEqual(6);
  });
});

describe("what the map shows of a tile", () => {
  it("is streets by size, railways, water and green, as in our drawings", () => {
    expect(kindOf("transportation", { class: "motorway" })).toBe("major");
    expect(kindOf("transportation", { class: "primary" })).toBe("major");
    expect(kindOf("transportation", { class: "tertiary" })).toBe("middle");
    expect(kindOf("transportation", { class: "minor" })).toBe("minor");
    expect(kindOf("transportation", { class: "rail", subclass: "rail" })).toBe("rail");
    expect(kindOf("water", { class: "lake" })).toBe("water");
    expect(kindOf("waterway", { class: "river" })).toBe("river");
    expect(kindOf("landcover", { class: "wood" })).toBe("wood");
    expect(kindOf("landcover", { class: "grass", subclass: "park" })).toBe("park");
    expect(kindOf("landuse", { class: "cemetery" })).toBe("park");
  });

  it("leaves out names, pins, buildings, paths and the rest", () => {
    for (const layer of ["place", "poi", "transportation_name", "water_name", "housenumber", "building"]) {
      expect(kindOf(layer, { class: "city" })).toBeNull();
    }
    expect(kindOf("transportation", { class: "path" })).toBeNull();
    expect(kindOf("transportation", { class: "service" })).toBeNull();
    expect(kindOf("transportation", { class: "rail", subclass: "tram" })).toBeNull();
    expect(kindOf("water", { class: "swimming_pool" })).toBeNull();
    expect(kindOf("waterway", { class: "ditch" })).toBeNull();
    expect(kindOf("landcover", { class: "farmland" })).toBeNull();
    expect(kindOf("landuse", { class: "residential" })).toBeNull();
  });
});
