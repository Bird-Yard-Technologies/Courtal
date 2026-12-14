// Server only: it reads the seed from disk, so a Client Component that imports it fails to build.
import type { Language } from "@/lib/language";
import { organiseReference, readSeed, type Seed } from "@/lib/reference/seed";

import type { FindReference } from "./form";

/** The Find a match sheet's reference data, with labels in the page's language. */
export function findReference(language: Language, seed: Seed = readSeed()): FindReference {
  const { HOURS, WINDOW_HOURS } = seed;
  const { sports, cities, timeWindows } = organiseReference(language, seed);
  // Inside a sentence: "Beginner games", "meciuri de nivel începător".
  const beginner = seed.LEVELS.find((level) => level.id === "beg");
  return {
    sports: sports.map(({ id, label }) => ({ id, label })),
    beginner: beginner ? (language === "ro" ? beginner.ro : beginner.en) : "",
    cities,
    timeWindows,
    hours: HOURS,
    windowHours: WINDOW_HOURS,
    weekdays: seed.WEEKDAYS.map((day) => (language === "ro" ? day.short_ro : day.short)),
  };
}
