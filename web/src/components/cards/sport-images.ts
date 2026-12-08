import type { StaticImageData } from "next/image";

import basketball from "./images/basketball.jpg";
import football from "./images/football.jpg";
import padel from "./images/padel.jpg";
import tennis from "./images/tennis.jpg";
import volleyball from "./images/volleyball.jpg";

/** The sports in kit/data/seed.json. */
export type SportId = "tennis" | "football" | "padel" | "volleyball" | "basketball";

/**
 * One court image per sport, copied from kit/assets/images/. They are generated placeholders; real venues
 * get real photos later (see kit/assets/images/README.md).
 */
export const SPORT_IMAGES: Record<SportId, StaticImageData> = {
  tennis,
  football,
  padel,
  volleyball,
  basketball,
};
