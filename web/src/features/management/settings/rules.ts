import type { components } from "@/lib/api/schema";

/** The rules for the bookings players make themselves (COURTAL-242). The staff are never held to them. */
export type Rules = components["schemas"]["ManagedBookingRules"];

/** Usual choices for each rule. What a venue already has is always one of them too. */
export const LENGTHS = [30, 60, 90, 120, 150, 180];
export const STEPS = [15, 30, 60] as const;
const NOTICE = [0, 30, 60, 120, 240, 720, 1440];
const CANCEL = [0, 60, 120, 240, 480, 720, 1440, 2880];
const AHEAD = [3, 7, 14, 21, 30, 60, 90];

const withOwn = (usual: readonly number[], own: number) =>
  [...new Set([...usual, own])].sort((a, b) => a - b);

export const noticeChoices = (own: number) => withOwn(NOTICE, own);
export const cancelChoices = (own: number) => withOwn(CANCEL, own);
export const aheadChoices = (own: number) => withOwn(AHEAD, own);
export const lengthChoices = (own: readonly number[]) =>
  [...new Set([...LENGTHS, ...own])].sort((a, b) => a - b);

/** With a length added or taken out, shortest first. The last one stays: players need at least one. */
export function toggleLength(lengths: readonly number[], length: number): number[] {
  if (!lengths.includes(length)) return [...lengths, length].sort((a, b) => a - b);
  return lengths.length > 1 ? lengths.filter((one) => one !== length) : [...lengths];
}

/** How to say some minutes: in whole days or hours when they are. */
export function amountOf(minutes: number): { unit: "days" | "hours" | "minutes"; n: number } {
  if (minutes >= 1440 && minutes % 1440 === 0) return { unit: "days", n: minutes / 1440 };
  if (minutes >= 60 && minutes % 60 === 0) return { unit: "hours", n: minutes / 60 };
  return { unit: "minutes", n: minutes };
}
