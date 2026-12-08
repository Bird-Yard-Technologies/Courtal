import { readFileSync } from "node:fs";
import path from "node:path";

/** The parts of kit/data/seed.json the gallery shows. */
export type GallerySeed = {
  sports: Array<{ id: string; label: string }>;
  levels: Array<{ value: string; label: string }>;
  positions: Record<"gk" | "def" | "mid" | "fwd", string>;
  timeWindows: Array<{ id: string; label: string; hours: string }>;
};

type Seed = {
  SPORTS: Array<{ id: string; en: string }>;
  LEVELS: Array<{ id: string; en: string }>;
  POSITIONS: Record<string, { en: string }>;
  TIME_WINDOWS: Array<{ id: string; en: string; h: string }>;
};

/**
 * Reads the seed from the kit when the page is built. The website's own data will come from the API; this
 * test page only needs a few labels, and the build cannot import files outside web/.
 */
export function loadGallerySeed(): GallerySeed {
  const file = path.join(process.cwd(), "..", "kit", "data", "seed.json");
  const seed = JSON.parse(readFileSync(file, "utf8")) as Seed;
  const position = (id: string) => seed.POSITIONS[id].en;
  return {
    sports: seed.SPORTS.map((sport) => ({ id: sport.id, label: sport.en })),
    levels: seed.LEVELS.map((level) => ({ value: level.id, label: level.en })),
    positions: { gk: position("gk"), def: position("def"), mid: position("mid"), fwd: position("fwd") },
    timeWindows: seed.TIME_WINDOWS.map((w) => ({ id: w.id, label: w.en, hours: w.h })),
  };
}
