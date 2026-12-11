// Server only: it reads from disk, so a Client Component that imports it fails to build.
import { readFileSync } from "node:fs";
import path from "node:path";

import type { Language } from "@/lib/language";

import type { HomeReference, LevelId, OrganiseReference, ShareReference, TimeWindowId } from "./types";

/** The parts of kit/data/seed.json the website reads. kit/data/README.md explains every key. */
export type Seed = {
  SPORTS: Array<{
    id: string;
    en: string;
    ro: string;
    fm: Array<{ id: string; en: string; ro: string; t: string; r: string; p: Array<[string, number]> }>;
  }>;
  DEFAULT_FORMAT: Record<string, string>;
  POSITIONS: Record<
    string,
    { en: string; rl: string; g?: number; s: string; pl: string; ro: string; rp: string }
  >;
  LEVELS: Array<{ id: LevelId; en: string; rl: string; ro: string }>;
  CITIES: Array<{ id: string; en: string; ro: string }>;
  VENUES: Array<{ id: string; name: string; short: string; sports: string[] }>;
  TIME_WINDOWS: Array<{ id: TimeWindowId; en: string; rl: string; ro: string; h: string; h_ro: string }>;
  WEEKDAYS: Array<{ id: string; en: string; short: string; short_ro: string; ro: string }>;
  /** The rows of the Find a match hour grid: each is that hour to the next. */
  HOURS: number[];
  /** The hours each time window covers. */
  WINDOW_HOURS: Record<TimeWindowId, number[]>;
  SHARE_APPS: Array<{ label: string; icon: string }>;
  SPORT_EMOJI: Record<string, string>;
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

/** The Share sheet's reference data, to describe a game in the page's language. */
export function shareReference(language: Language, seed: Seed = readSeed()): ShareReference {
  const ro = language === "ro";
  return {
    positions: Object.fromEntries(
      Object.entries(seed.POSITIONS).map(([id, position]) => [
        id,
        {
          one: ro ? position.ro : position.s,
          other: ro ? position.rp : position.pl,
          generic: position.g === 1,
        },
      ]),
    ),
    levels: Object.fromEntries(seed.LEVELS.map((level) => [level.id, ro ? level.rl : level.en])) as Record<
      LevelId,
      string
    >,
    timeWindows: Object.fromEntries(
      seed.TIME_WINDOWS.map((w) => [w.id, ro ? w.ro : w.en.toLocaleLowerCase("en")]),
    ) as Record<TimeWindowId, string>,
    weekdays: seed.WEEKDAYS.map((day) => (ro ? day.short_ro : day.short)),
    appIcons: Object.fromEntries(seed.SHARE_APPS.map((app) => [app.label.toLowerCase(), app.icon])),
  };
}

/** Home's and the Games tab's reference data: sport menus and chips, the city pill and game cards. */
export function homeReference(language: Language, seed: Seed = readSeed()): HomeReference {
  const ro = language === "ro";
  return {
    sports: seed.SPORTS.map((sport) => ({
      id: sport.id,
      label: ro ? sport.ro : sport.en,
      emoji: seed.SPORT_EMOJI[sport.id] ?? "",
    })),
    cities: Object.fromEntries(seed.CITIES.map((city) => [city.id, ro ? city.ro : city.en])),
    levels: Object.fromEntries(seed.LEVELS.map((level) => [level.id, ro ? level.rl : level.en])) as Record<
      LevelId,
      string
    >,
    weekdays: seed.WEEKDAYS.map((day) => (ro ? day.short_ro : day.short)),
  };
}
