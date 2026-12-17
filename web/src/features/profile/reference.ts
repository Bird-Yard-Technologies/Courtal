// Server only: it reads the seed from disk (see src/lib/reference/seed.ts).
import type { Language } from "@/lib/language";
import { readSeed, type Seed } from "@/lib/reference/seed";

import type { ProfileReference } from "./reference-types";

/**
 * The positions of each sport that has them, over all its formats, in the seed's order: football's
 * goalkeeper to forward, padel's sides. A format with one kind of spot, such as tennis or a 3v3, has none.
 */
function positionsBySport(ro: boolean, seed: Seed): ProfileReference["positions"] {
  return Object.fromEntries(
    seed.SPORTS.flatMap((sport) => {
      const used = new Set(
        sport.fm.flatMap((format) => (format.p.length > 1 ? format.p.map(([id]) => id) : [])),
      );
      const positions = Object.entries(seed.POSITIONS)
        .filter(([id]) => used.has(id))
        .map(([id, position]) => ({ id, label: ro ? position.rl : position.en }));
      return positions.length ? [[sport.id, positions]] : [];
    }),
  );
}

/** The Profile tab's reference data, with labels in the page's language. */
export function profileReference(language: Language, seed: Seed = readSeed()): ProfileReference {
  const ro = language === "ro";
  return {
    sports: seed.SPORTS.map((sport) => ({ id: sport.id, label: ro ? sport.ro : sport.en })),
    positions: positionsBySport(ro, seed),
    levels: seed.LEVELS.map((level) => ({ id: level.id, label: ro ? level.rl : level.en })),
    cities: Object.fromEntries(seed.CITIES.map((city) => [city.id, ro ? city.ro : city.en])),
  };
}
