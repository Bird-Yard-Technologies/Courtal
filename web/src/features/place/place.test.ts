import { describe, expect, it } from "vitest";

import en from "@/i18n/en.json";
import ro from "@/i18n/ro.json";

import { cityNameOf, countyName, placeLine, searchable, type Place } from "./place";

const place = (changes: Partial<Place> = {}): Place => ({
  id: "bv",
  name: "Brașov",
  kind: "municipality",
  county: "Brașov",
  cityId: "bv",
  cityName: "Brașov",
  centre: { lat: 45.6427, lng: 25.5887 },
  ...changes,
});

const FLORESTI = place({
  id: "floresti-cj",
  name: "Florești",
  kind: "commune",
  county: "Cluj",
  cityId: "cluj",
  cityName: "Cluj-Napoca",
});

describe("a match in the place search", () => {
  it("shows its county, so places with the same name can be told apart", () => {
    expect(placeLine(place(), en.place)).toBe("Brașov county");
    expect(placeLine(place(), ro.place)).toBe("județul Brașov");
  });

  it("says which city a commune of a metropolitan area belongs to (decision D5)", () => {
    expect(placeLine(FLORESTI, en.place)).toBe("Cluj county, part of Cluj-Napoca");
    expect(placeLine(FLORESTI, ro.place)).toBe("județul Cluj, face parte din Cluj-Napoca");
  });

  it("names Bucharest, which is not a county", () => {
    expect(countyName("București", en.place)).toBe("Bucharest");
    expect(countyName("București", ro.place)).toBe("București");
    const voluntari = place({
      id: "voluntari",
      name: "Voluntari",
      kind: "town",
      county: "Ilfov",
      cityId: "buc",
      cityName: "București",
    });
    expect(placeLine(voluntari, en.place)).toBe("Ilfov county, part of București");
  });
});

describe("the search text", () => {
  it("needs 2 to 60 characters, as the API", () => {
    expect(searchable("b")).toBe(false);
    expect(searchable(" br ")).toBe(true);
    expect(searchable("x".repeat(61))).toBe(false);
  });
});

describe("a city's name", () => {
  const seed = { cluj: "Cluj-Napoca", bv: "Brașov" };

  it("comes from the player's place, the seed cities, or a lookup", () => {
    expect(cityNameOf("cluj", { place: FLORESTI, seed: {}, looked: {} })).toBe("Cluj-Napoca");
    expect(cityNameOf("bv", { place: null, seed, looked: {} })).toBe("Brașov");
    expect(cityNameOf("sibiu", { place: null, seed, looked: { sibiu: "Sibiu" } })).toBe("Sibiu");
  });

  it("is not known yet for a city nobody looked up", () => {
    expect(cityNameOf("sibiu", { place: null, seed, looked: {} })).toBeNull();
  });
});
