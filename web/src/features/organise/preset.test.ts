import { describe, expect, it } from "vitest";

import { readSeed, organiseReference } from "@/lib/reference/seed";

import { factsOf, initialState, makeReducer, venueName } from "./form";
import { organiseEntry, parsePreset, presetActions } from "./preset";

describe("the Organise preset in the sheet's address", () => {
  it("writes the choices after the sheet's name", () => {
    expect(organiseEntry({ court: "have", sportId: "tennis", venueId: "clujana" })).toBe(
      "organise:have:tennis:clujana",
    );
    expect(organiseEntry({ court: "find_later", sportId: "football" })).toBe("organise:find_later:football");
    expect(organiseEntry({ court: "find_later" })).toBe("organise:find_later");
    // A venue whose sports are not filled in yet comes without one (decision D5).
    expect(organiseEntry({ court: "have", venueId: "baza" })).toBe("organise:have::baza");
    expect(parsePreset("have::baza")).toEqual({ court: "have", venueId: "baza" });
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

  it("carries the group it is for (COURTAL-396)", () => {
    const entry = organiseEntry({ court: "have", sportId: "tennis", groupId: "7d1f-g" });
    expect(entry).toBe("organise:have:tennis::::7d1f-g");
    const preset = parsePreset(entry.slice("organise:".length))!;
    expect(preset).toEqual({ court: "have", sportId: "tennis", groupId: "7d1f-g" });
    expect(presetActions(preset)).toEqual([
      { type: "sport", sportId: "tennis" },
      { type: "court", court: "have" },
      { type: "group", groupId: "7d1f-g" },
    ]);
  });

  it("carries days and time windows for Find one later", () => {
    const preset = {
      court: "find_later" as const,
      sportId: "tennis",
      days: ["2026-12-12", "2026-12-14"],
      windows: ["evening" as const, "morning" as const],
    };
    const entry = organiseEntry(preset);
    expect(entry).toBe("organise:find_later:tennis::2026-12-12.2026-12-14:evening.morning");
    expect(parsePreset(entry.slice("organise:".length))).toEqual(preset);
    // Days alone, and nothing the form cannot hold.
    expect(organiseEntry({ court: "find_later", sportId: "tennis", days: ["2026-12-12"] })).toBe(
      "organise:find_later:tennis::2026-12-12",
    );
    expect(parsePreset("find_later:tennis::tomorrow.2026-12-12:night.evening")).toEqual({
      court: "find_later",
      sportId: "tennis",
      days: ["2026-12-12"],
      windows: ["evening"],
    });
  });

  it("picks those days and windows in the form, in place of the ones it had", () => {
    const reference = organiseReference("en", readSeed());
    const reduce = makeReducer(reference);
    const start = { ...initialState(reference, "football", "cluj"), days: ["2026-12-10"] };
    const state = presetActions({
      court: "find_later",
      sportId: "tennis",
      days: ["2026-12-14", "2026-12-12", "2026-12-12"],
      windows: ["evening", "morning"],
    }).reduce(reduce, start);
    expect(state.sportId).toBe("tennis");
    expect(state.court).toBe("find_later");
    expect(state.days).toEqual(["2026-12-12", "2026-12-14"]);
    expect(state.windows).toEqual(["evening", "morning"]);
    // Anytime stands alone, as when it is picked by hand.
    const anytime = presetActions({
      court: "find_later",
      days: ["2026-12-12"],
      windows: ["evening", "anytime"],
    }).reduce(reduce, start);
    expect(anytime.windows).toEqual(["anytime"]);
  });

  it("picks the sport, the court and the venue, as Organise a game here does", () => {
    const reference = organiseReference("en", readSeed());
    const reduce = makeReducer(reference);
    const start = initialState(reference, "football", "buc");
    expect(start.cityId).toBe("buc");
    const state = presetActions(
      { court: "have", sportId: "tennis", venueId: "unirea" },
      factsOf(reference, "unirea"),
    ).reduce(reduce, { ...start, court: "find_later" });
    expect(state.sportId).toBe("tennis");
    expect(state.formatId).toBe(reference.sports.find((s) => s.id === "tennis")!.defaultFormatId);
    expect(state.cityId).toBe("cluj");
    expect(state.court).toBe("have");
    expect(venueName(state)).toBe("Baza Sportivă Unirea");
  });

  it("switches to Find one later and keeps the venue empty", () => {
    const reference = organiseReference("en", readSeed());
    const state = presetActions({ court: "find_later", sportId: "padel" }).reduce(
      makeReducer(reference),
      initialState(reference),
    );
    expect(state.sportId).toBe("padel");
    expect(state.court).toBe("find_later");
    expect(state.venueId).toBeNull();
  });
});
