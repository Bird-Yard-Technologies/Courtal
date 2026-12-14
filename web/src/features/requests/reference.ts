// Server only: it reads the seed from disk, so a Client Component that imports it fails to build.
import type { Language } from "@/lib/language";
import { readSeed, type Seed } from "@/lib/reference/seed";

import type { RequestsReference } from "./request";

/** The results screen's and Your requests' reference data, with labels in the page's language. */
export function requestsReference(language: Language, seed: Seed = readSeed()): RequestsReference {
  const ro = language === "ro";
  const beginner = seed.LEVELS.find((level) => level.id === "beg");
  return {
    sports: seed.SPORTS.map((sport) => ({ id: sport.id, label: ro ? sport.ro : sport.en })),
    cities: seed.CITIES.map((city) => ({ id: city.id, label: ro ? city.ro : city.en })),
    timeWindows: seed.TIME_WINDOWS.map((w) => ({
      id: w.id,
      label: ro ? w.rl : w.en,
      hours: ro ? w.h_ro : w.h,
      // Inside a sentence: "in the evening", "seara".
      phrase: ro ? w.ro : w.ph,
    })),
    weekdays: seed.WEEKDAYS.map((day) => (ro ? day.short_ro : day.short)),
    hourCount: seed.HOURS.length,
    beginner: beginner ? (ro ? beginner.ro : beginner.en) : "",
  };
}
