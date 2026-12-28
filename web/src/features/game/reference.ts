// Server only: it reads the seed from disk (see src/lib/reference/seed.ts).
import type { Language } from "@/lib/language";
import { readSeed, type Seed } from "@/lib/reference/seed";
import type { LevelId } from "@/lib/reference";

/** What the game sheet and the player sheet need from kit/data/seed.json, in the page's language. */
export type GameSheetReference = {
  /** Sport names by id: "Football", "Fotbal". */
  sports: Record<string, string>;
  /**
   * Positions by id. `label` is the row's name ("Goalkeeper", "Portar"); `inSentence` is the name inside a
   * sentence ("Ask to join as goalkeeper", "Cere să intri ca portar").
   */
  positions: Record<string, { label: string; inSentence: string }>;
  /** Levels in order, from beginner to advanced: "Intermediate", "Mediu". */
  levels: { id: LevelId; label: string }[];
  /** Times of day by id, as inside a sentence: "evening", "seara". */
  timeWindows: Record<string, string>;
};

export function gameSheetReference(language: Language, seed: Seed = readSeed()): GameSheetReference {
  const ro = language === "ro";
  return {
    sports: Object.fromEntries(seed.SPORTS.map((sport) => [sport.id, ro ? sport.ro : sport.en])),
    positions: Object.fromEntries(
      Object.entries(seed.POSITIONS).map(([id, position]) => [
        id,
        {
          label: ro ? position.rl : position.en,
          // The prototype writes the row's name in lower case ("Ask to join as right side"); Romanian takes
          // the seed's form for sentences ("jucător pe dreapta").
          inSentence: ro ? position.ro : position.en.toLocaleLowerCase("en"),
        },
      ]),
    ),
    levels: seed.LEVELS.map((level) => ({ id: level.id, label: ro ? level.rl : level.en })),
    timeWindows: Object.fromEntries(
      seed.TIME_WINDOWS.map((w) => [w.id, ro ? w.ro : w.en.toLocaleLowerCase("en")]),
    ),
  };
}
