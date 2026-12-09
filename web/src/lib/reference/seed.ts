// Server only: it reads from disk, so a Client Component that imports it fails to build.
import { readFileSync } from "node:fs";
import path from "node:path";

import type { Language } from "@/lib/language";

import type { LevelId, OrganiseReference, TimeWindowId } from "./types";

/** The parts of kit/data/seed.json the website reads. kit/data/README.md explains every key. */
export type Seed = {
  SPORTS: Array<{
    id: string;
    en: string;
    ro: string;
    fm: Array<{ id: string; en: string; ro: string; t: string; r: string; p: Array<[string, number]> }>;
  }>;
  DEFAULT_FORMAT: Record<string, string>;
  POSITIONS: Record<string, { en: string; rl: string; g?: number }>;
  LEVELS: Array<{ id: LevelId; en: string; rl: string }>;
  CITIES: Array<{ id: string; en: string; ro: string }>;
  VENUES: Array<{ id: string; name: string; short: string; sports: string[] }>;
  TIME_WINDOWS: Array<{ id: TimeWindowId; en: string; rl: string; h: string; h_ro: string }>;
};

/** The city every venue in the seed is in: the venues come from interviews in Cluj-Napoca. */
const VENUE_CITY = "cluj";

let cached: Seed | undefined;

/**
 * Reads the seed from the kit when pages are built. The build cannot import files outside web/, so it is
 * read from disk; the website must be built from the whole repository.
 */
export function readSeed(): Seed {
  cached ??= JSON.parse(
    readFileSync(path.join(process.cwd(), "..", "kit", "data", "seed.json"), "utf8"),
  ) as Seed;
  return cached;
}

/** The Organise sheet's reference data, with labels in the page's language. */
export function organiseReference(language: Language, seed: Seed = readSeed()): OrganiseReference {
  const ro = language === "ro";
  return {
    sports: seed.SPORTS.map((sport) => ({
      id: sport.id,
      label: ro ? sport.ro : sport.en,
      defaultFormatId: seed.DEFAULT_FORMAT[sport.id] ?? sport.fm[0].id,
      formats: sport.fm.map((format) => ({
        id: format.id,
        label: ro ? format.ro : format.en,
        title: ro ? format.r : format.t,
        positions: format.p.map(([id, count]) => ({ id, count })),
      })),
    })),
    positions: Object.fromEntries(
      Object.entries(seed.POSITIONS).map(([id, position]) => [
        id,
        { label: ro ? position.rl : position.en, generic: position.g === 1 },
      ]),
    ),
    levels: seed.LEVELS.map((level) => ({ id: level.id, label: ro ? level.rl : level.en })),
    cities: seed.CITIES.map((city) => ({ id: city.id, label: ro ? city.ro : city.en })),
    venues: seed.VENUES.map((venue) => ({
      id: venue.id,
      name: venue.name,
      short: venue.short,
      sports: venue.sports,
      cityId: VENUE_CITY,
    })),
    timeWindows: seed.TIME_WINDOWS.map((w) => ({
      id: w.id,
      label: ro ? w.rl : w.en,
      hours: ro ? w.h_ro : w.h,
    })),
  };
}
