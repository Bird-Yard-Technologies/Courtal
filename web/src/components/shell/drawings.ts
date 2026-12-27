import type { StaticImageData } from "next/image";

import bm from "./maps/bm-light.svg";
import bmDark from "./maps/bm-dark.svg";
import buc from "./maps/buc-light.svg";
import bucDark from "./maps/buc-dark.svg";
import bv from "./maps/bv-light.svg";
import bvDark from "./maps/bv-dark.svg";
import cluj from "./maps/cluj-light.svg";
import clujDark from "./maps/cluj-dark.svg";
import iasi from "./maps/iasi-light.svg";
import iasiDark from "./maps/iasi-dark.svg";
import tm from "./maps/tm-light.svg";
import tmDark from "./maps/tm-dark.svg";
import type { Tone } from "./map-tiles";

/** Our own drawings of the seed's cities (scripts/generate-city-maps.mjs), by city. */
export const DRAWINGS: Record<string, Record<Tone, StaticImageData>> = {
  cluj: { light: cluj, dark: clujDark },
  buc: { light: buc, dark: bucDark },
  bv: { light: bv, dark: bvDark },
  tm: { light: tm, dark: tmDark },
  iasi: { light: iasi, dark: iasiDark },
  bm: { light: bm, dark: bmDark },
};
