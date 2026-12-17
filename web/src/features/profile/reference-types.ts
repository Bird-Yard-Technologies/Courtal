import type { LevelId } from "@/lib/reference";

/** The reference data the Profile tab and its sheets need, from kit/data/seed.json, in one language. */
export type ProfileReference = {
  /** Every sport, in the seed's order. */
  sports: { id: string; label: string }[];
  /** The positions you can prefer, by sport id. A sport without positions, such as tennis, is not there. */
  positions: Record<string, { id: string; label: string }[]>;
  /** Beginner to Advanced, in order: the Level card has one bar per level. */
  levels: { id: LevelId; label: string }[];
  /** City names by id: "Cluj-Napoca". */
  cities: Record<string, string>;
};
