import { describe, expect, it } from "vitest";

import { organiseReference, readSeed } from "./seed";

describe("the Organise sheet's reference data", () => {
  it("comes from kit/data/seed.json, with the API's ids", () => {
    const reference = organiseReference("en");
    const seed = readSeed();
    expect(reference.sports.map((s) => s.id)).toEqual(seed.SPORTS.map((s) => s.id));
    const football = reference.sports.find((s) => s.id === "football")!;
    expect(football.defaultFormatId).toBe("6v6");
    const sixASide = football.formats.find((f) => f.id === "6v6")!;
    expect(sixASide).toMatchObject({ label: "6v6", title: "Football 6v6" });
    expect(sixASide.positions.reduce((sum, p) => sum + p.count, 0)).toBe(12);
    expect(reference.levels.map((l) => l.id)).toEqual(["beg", "int", "adv"]);
    expect(reference.timeWindows[0]).toEqual({ id: "anytime", label: "Anytime", hours: "Any hour" });
  });

  it("puts every venue in Cluj-Napoca, with the sports it hosts", () => {
    const reference = organiseReference("en");
    expect(reference.venues.every((v) => v.cityId === "cluj")).toBe(true);
    expect(reference.venues.find((v) => v.id === "faget")).toMatchObject({
      name: "Făget Sport Arena",
      sports: ["football"],
    });
  });

  it("has labels in Romanian", () => {
    const reference = organiseReference("ro");
    expect(reference.sports.find((s) => s.id === "football")!.formats[1].title).toBe("Fotbal 6v6");
    expect(reference.positions.gk).toEqual({ label: "Portar", generic: false });
    expect(reference.positions.player.generic).toBe(true);
    expect(reference.levels.find((l) => l.id === "int")!.label).toBe("Mediu");
    expect(reference.cities.find((c) => c.id === "buc")!.label).toBe("București");
    expect(reference.timeWindows[0]).toEqual({ id: "anytime", label: "Oricând", hours: "Orice oră" });
  });
});
