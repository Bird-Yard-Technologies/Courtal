import { describe, expect, it } from "vitest";

import { readSeed, organiseReference } from "@/lib/reference/seed";

import { initialState, makeReducer, venueName } from "./form";
import { organiseEntry, parsePreset, presetActions } from "./preset";

describe("the Organise preset in the sheet's address", () => {
  it("writes the choices after the sheet's name", () => {
    expect(organiseEntry({ court: "have", sportId: "tennis", venueId: "clujana" })).toBe(
      "organise:have:tennis:clujana",
    );
    expect(organiseEntry({ court: "find_later", sportId: "football" })).toBe("organise:find_later:football");
    expect(organiseEntry({ court: "find_later" })).toBe("organise:find_later");
    // A venue needs its sport.
    expect(organiseEntry({ court: "have", venueId: "clujana" })).toBe("organise:have");
  });

  it("reads them back", () => {
    expect(parsePreset("have:tennis:clujana")).toEqual({
      court: "have",
      sportId: "tennis",
      venueId: "clujana",
    });
    expect(parsePreset("find_later:football")).toEqual({ court: "find_later", sportId: "football" });
    expect(parsePreset("find_later")).toEqual({ court: "find_later" });
    expect(parsePreset("nonsense:tennis")).toBeNull();
    expect(parsePreset(undefined)).toBeNull();
  });

  it("picks the sport, the court and the venue, as Organise a game here does", () => {
    const reference = organiseReference("en", readSeed());
    const reduce = makeReducer(reference);
    const start = initialState(reference, "football", "buc");
    expect(start.cityId).toBe("buc");
    const state = presetActions({ court: "have", sportId: "tennis", venueId: "unirea" }, "cluj").reduce(
      reduce,
      { ...start, court: "find_later" },
    );
    expect(state.sportId).toBe("tennis");
    expect(state.formatId).toBe(reference.sports.find((s) => s.id === "tennis")!.defaultFormatId);
    expect(state.cityId).toBe("cluj");
    expect(state.court).toBe("have");
    expect(venueName(reference, state)).toBe("Baza Sportivă Unirea");
  });

  it("switches to Find one later and keeps the venue empty", () => {
    const reference = organiseReference("en", readSeed());
    const state = presetActions({ court: "find_later", sportId: "padel" }, "cluj").reduce(
      makeReducer(reference),
      initialState(reference),
    );
    expect(state.sportId).toBe("padel");
    expect(state.court).toBe("find_later");
    expect(state.venueId).toBeNull();
  });
});
