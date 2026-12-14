import { tmpdir } from "node:os";

import { describe, expect, it, vi } from "vitest";

import {
  homeReference,
  invitePreviewReference,
  inviteReference,
  organiseReference,
  readSeed,
  shareReference,
} from "./seed";

describe("a fourth level in the seed (decision D24)", () => {
  const seed = readSeed();
  const withElite = {
    ...seed,
    LEVELS: [
      ...seed.LEVELS.filter((level) => level.id !== "elite"),
      { id: "elite" as const, en: "Elite", rl: "Elită", ro: "elită", from: 6, to: 7 },
    ],
  };

  it("is offered by the Organise sheet, last", () => {
    expect(organiseReference("en", withElite).levels).toEqual([
      { id: "beg", label: "Beginner" },
      { id: "int", label: "Intermediate" },
      { id: "adv", label: "Advanced" },
      { id: "elite", label: "Elite" },
    ]);
    expect(organiseReference("ro", withElite).levels.at(-1)).toEqual({ id: "elite", label: "Elită" });
  });

  it("has a name on cards, in invites and in previews", () => {
    expect(homeReference("en", withElite).levels.elite).toBe("Elite");
    expect(shareReference("ro", withElite).levels.elite).toBe("Elită");
    expect(inviteReference("en", withElite).levels.elite).toBe("Elite");
    expect(invitePreviewReference("ro", withElite).levels.elite).toBe("elită");
    expect(invitePreviewReference("en", withElite).levels.elite).toBe("elite");
  });
});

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
    // Beginner, Intermediate and Advanced, and Elite once the seed has it (decision D24).
    const levels = reference.levels.map((l) => l.id);
    expect(levels.slice(0, 3)).toEqual(["beg", "int", "adv"]);
    expect(["beg,int,adv", "beg,int,adv,elite"]).toContain(levels.join(","));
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

describe("the invite page's reference data", () => {
  it("names positions for the rows and for sentences, and the city for the map", () => {
    const reference = inviteReference("en");
    expect(reference.positions.gk).toEqual({
      label: "Goalkeeper",
      one: "goalkeeper",
      other: "goalkeepers",
      generic: false,
    });
    expect(reference.positions.player.generic).toBe(true);
    expect(reference.levels.int).toBe("Intermediate");
    expect(reference.timeWindows.evening).toEqual({ label: "Evening", hours: "19-23" });
    expect(reference.weekdays).toHaveLength(7);
    expect(reference.weekdays[5]).toBe("Sat");
    expect(reference.city).toBe("Cluj-Napoca");
  });

  it("has labels in Romanian", () => {
    const reference = inviteReference("ro");
    expect(reference.positions.gk).toMatchObject({ label: "Portar", one: "portar", other: "portari" });
    expect(reference.levels.int).toBe("Mediu");
    expect(reference.timeWindows.evening.label).toBe("Seara");
    expect(reference.weekdays[5]).toBe("Sâm");
  });

  it("takes the link preview's lines from the seed's invite message", () => {
    expect(invitePreviewReference("en")).toMatchObject({
      fixedTitle: "{format}, {when} at {time}. Who's in?",
      fixedPlace: "At {venue}, {level} level.",
      laterTitle: "{format} this week. Who's in?",
      laterLevel: "{Level} level.",
      and: "and",
    });
    expect(invitePreviewReference("en").weekdays[5]).toBe("Saturday");
    expect(invitePreviewReference("en").levels.int).toBe("intermediate");
    expect(invitePreviewReference("ro")).toMatchObject({
      fixedTitle: "{format}, {when} la {time}. Cine vine?",
      fixedPlace: "La {venue}, nivel {level}.",
      laterTitle: "{format} săptămâna asta. Cine vine?",
      laterLevel: "Nivel {level}.",
      and: "și",
    });
    expect(invitePreviewReference("ro").weekdays[5]).toBe("sâmbătă");
    expect(invitePreviewReference("ro").levels.int).toBe("mediu");
  });
});

describe("the seed at run time", () => {
  // The production image holds the built website without kit/. The invite page is made per visitor, so
  // reading the seed must not depend on a file beside the website (courtal.ro/g/{code} failed on this).
  it("needs no file from the kit once the website is built", async () => {
    const repository = process.cwd();
    process.chdir(tmpdir());
    try {
      // A fresh copy of the module, so nothing read earlier in this file is reused.
      vi.resetModules();
      const fresh = await import("./seed");
      expect(fresh.readSeed().SPORTS.map((sport) => sport.id)).toContain("tennis");
      expect(fresh.inviteReference("ro").positions.gk.label).toBe("Portar");
    } finally {
      process.chdir(repository);
    }
  });
});
