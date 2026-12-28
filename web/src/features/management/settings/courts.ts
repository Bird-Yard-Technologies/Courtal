import type { components } from "@/lib/api/schema";

import type { ManagedVenue } from "../venue";

/** What a court's row in Settings works with (designs 9 to 11, COURTAL-241). */

export type Court = components["schemas"]["ManagedCourt"];
export type CourtInput = components["schemas"]["ManagedCourtInput"];
export type Surface = components["schemas"]["CourtSurface"];

/** What each sport is played on, the most usual one first. */
const SURFACES: Record<string, Surface[]> = {
  tennis: ["clay", "hard", "grass", "artificial_grass"],
  padel: ["artificial_grass"],
  football: ["artificial_grass", "grass", "parquet"],
  volleyball: ["parquet", "sand", "hard"],
  basketball: ["parquet", "asphalt", "hard"],
};

export const surfacesFor = (sportId: string): Surface[] => SURFACES[sportId] ?? SURFACES.tennis;

/** A court while it is changed: the price as it is typed. */
export type CourtDraft = Omit<CourtInput, "pricePerHourRon"> & { price: string };

export const draftOf = ({
  name,
  sportIds,
  surface,
  indoor,
  pricePerHourRon,
  openingHours,
  version,
}: Court): CourtDraft => ({
  name,
  sportIds,
  surface,
  indoor,
  openingHours,
  version,
  price: String(pricePerHourRon),
});

/** The very first court comes filled in, but for its price (design 11). */
export const firstCourt = (name: string): CourtDraft => ({
  name,
  sportIds: ["tennis"],
  surface: "clay",
  indoor: false,
  openingHours: null,
  price: "",
});

/** Another sport brings its own usual surface, unless it is played on this one too. */
export function withSport(draft: CourtDraft, sportId: string): CourtDraft {
  const surfaces = surfacesFor(sportId);
  const keeps = draft.surface && surfaces.includes(draft.surface);
  return { ...draft, sportIds: [sportId], surface: keeps ? draft.surface : surfaces[0] };
}

/** "120", "120 lei" and "120 RON" are 120. Null when it is not a whole price the API takes. */
export function priceFrom(typed: string): number | null {
  const digits = /^\s*(\d{1,5})\s*(lei|ron)?\s*$/i.exec(typed)?.[1];
  return digits && Number(digits) <= 10_000 ? Number(digits) : null;
}

/** What to send, or what is missing. */
export function inputOf(draft: CourtDraft): CourtInput | { missing: ("name" | "price")[] } {
  const { price, ...rest } = draft;
  const name = draft.name.trim();
  const pricePerHourRon = priceFrom(price);
  if (!name || pricePerHourRon === null) {
    return {
      missing: [...(name ? [] : ["name" as const]), ...(pricePerHourRon === null ? ["price" as const] : [])],
    };
  }
  return { ...rest, name, pricePerHourRon };
}

const bare = (name: string) => name.replace(/\s/g, "").toLowerCase();

/** Whether one of the courts has this name, whatever its capitals and spaces, as the API compares them. */
export const hasName = (courts: readonly Pick<Court, "name">[], name: string) =>
  courts.some((court) => bare(court.name) === bare(name));

/** The name after the last court's: "Teren 4" after "Teren 3", or the usual name with the next number. */
export function nextName(courts: readonly Pick<Court, "name">[], usual: (n: number) => string): string {
  const numbered = courts.map(({ name }) => /^(.*?)(\d{1,4})$/.exec(name.trim()));
  const last = numbered.at(-1);
  if (!last) return usual(courts.length + 1);
  const numbers = numbered.flatMap((one) => (one?.[1] === last[1] ? [Number(one[2])] : []));
  return `${last[1]}${Math.max(...numbers) + 1}`;
}

/** Whether this court has prices by hour, so its own price counts only when none of them does. */
export const hasHourPrices = ({ prices }: ManagedVenue, courtId: string) =>
  prices.prices.some(({ courtIds }) => courtIds.length === 0 || courtIds.includes(courtId));

export function moved<T>(list: readonly T[], index: number, by: -1 | 1): T[] {
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(index + by, 0, item);
  return next;
}
