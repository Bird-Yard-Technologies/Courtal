// Server only: it reads the seed from disk (see src/lib/reference/seed.ts).
import type { Language } from "@/lib/language";
import { readSeed, type Seed } from "@/lib/reference/seed";

import type { ProfileReference } from "./reference-types";

/** The Profile tab's reference data, with labels in the page's language. */
export function profileReference(language: Language, seed: Seed = readSeed()): ProfileReference {
  const ro = language === "ro";
  return {
    sports: seed.SPORTS.map((sport) => ({ id: sport.id, label: ro ? sport.ro : sport.en })),
    levels: seed.LEVELS.map((level) => ({ id: level.id, label: ro ? level.rl : level.en })),
    cities: Object.fromEntries(seed.CITIES.map((city) => [city.id, ro ? city.ro : city.en])),
  };
}
