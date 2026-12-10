import { describe, expect, it } from "vitest";

import { homeReference, organiseReference, readSeed, shareReference } from "./seed";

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

describe("the Share sheet's reference data", () => {
  it("has position names in the singular and plural, for sentences", () => {
    const en = shareReference("en");
    expect(en.positions.def).toEqual({ one: "defender", other: "defenders", generic: false });
    expect(en.positions.player.generic).toBe(true);
    expect(en.levels.int).toBe("Intermediate");
    expect(en.timeWindows.evening).toBe("evening");
    expect(en.weekdays[5]).toBe("Sat");
    expect(en.appIcons.whatsapp).toMatch(/^M/);
    expect(en.appIcons.mail).toMatch(/^M/);
  });

  it("has them in Romanian", () => {
    const ro = shareReference("ro");
    expect(ro.positions.def).toEqual({ one: "fundaș", other: "fundași", generic: false });
    expect(ro.levels.int).toBe("Mediu");
    expect(ro.timeWindows.evening).toBe("seara");
    expect(ro.weekdays[5]).toBe("Sâm");
  });
});

describe("Home's reference data", () => {
  it("has the sports for the main sport menu, with their emoji", () => {
    const en = homeReference("en");
    expect(en.sports.map((s) => s.id)).toEqual(["tennis", "football", "volleyball", "padel", "basketball"]);
    expect(en.sports[1]).toEqual({ id: "football", label: "Football", emoji: "⚽" });
    expect(en.cities.cluj).toBe("Cluj-Napoca");
    expect(en.levels.adv).toBe("Advanced");
    expect(en.weekdays[2]).toBe("Wed");
  });

  it("has them in Romanian", () => {
    const ro = homeReference("ro");
    expect(ro.sports[1].label).toBe("Fotbal");
    expect(ro.cities.buc).toBe("București");
    expect(ro.levels.int).toBe("Mediu");
    expect(ro.weekdays[2]).toBe("Mie");
  });
});
