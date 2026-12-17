import type { components } from "@/lib/api/schema";

export type SignUpSettings = components["schemas"]["SignUpSettings"];
export type SignUpRule = components["schemas"]["SignUpRule"];
export type SignUpTime = components["schemas"]["SignUpTime"];
export type Subgroup = components["schemas"]["Subgroup"];
export type LastWave = components["schemas"]["LastWave"];

/** "Who gets the spots", in the story's order (F2). */
export const RULES: readonly SignUpRule[] = [
  "first_come",
  "rotation",
  "sat_out_first",
  "reliable_first",
  "organiser_picks",
];
export const SUBGROUP_COUNTS = [2, 3, 4] as const;
export const SUBGROUPS: readonly Subgroup[] = ["a", "b", "c", "d"];
export const WAVES = [30, 60, 120] as const;
/** "Play with at least" (COURTAL-193): from 2 to 14 players, or no minimum. */
export const MIN_PLAYERS: readonly number[] = Array.from({ length: 13 }, (_, i) => i + 2);
export const LAST_WAVES: readonly LastWave[] = ["nobody", "other_group", "everyone"];
/** The three times, in the order they must come (SignUpSettings). */
export const TIMES = ["opensAt", "closesAt", "lateAfter"] as const;
export type TimeKey = (typeof TIMES)[number];
/** Two days before, the day before, the game's day. */
export const DAYS_BEFORE = [2, 1, 0] as const;
/** Every half hour of a day, as the API takes them. */
export const CLOCK = Array.from(
  { length: 48 },
  (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`,
);

/** Minutes from two days before the game's day at 00:00: later moments give bigger numbers. */
export function momentOf(time: SignUpTime): number {
  const [hours, minutes] = time.time.split(":").map(Number);
  return (2 - time.daysBefore) * 24 * 60 + hours * 60 + minutes;
}

/** Sign-up opens, then closes, then cancelling becomes late, as the API asks. */
export function timesInOrder(settings: Pick<SignUpSettings, TimeKey>): boolean {
  return (
    momentOf(settings.opensAt) < momentOf(settings.closesAt) &&
    momentOf(settings.closesAt) < momentOf(settings.lateAfter)
  );
}

/**
 * The settings as `PATCH /groups/{id}` takes them: the subgroup count only with `rotation`, the other group
 * only when the last wave goes to one, and the minimum to play as it was.
 */
export function settingsToSave(settings: SignUpSettings): SignUpSettings {
  const { subgroupCount, lastWaveGroupId, minPlayers, ...rest } = settings;
  return {
    ...rest,
    // Left out, there is no minimum: the settings are replaced as a whole (GroupUpdate).
    ...(typeof minPlayers === "number" ? { minPlayers } : {}),
    ...(settings.rule === "rotation" ? { subgroupCount: subgroupCount ?? 2 } : {}),
    ...(settings.lastWave === "other_group" && lastWaveGroupId ? { lastWaveGroupId } : {}),
  };
}

/** The settings with "Play with at least" set to `n`, or with no minimum for `null`. */
export function withMinPlayers(settings: SignUpSettings, n: number | null): SignUpSettings {
  const next = { ...settings };
  delete next.minPlayers;
  return n === null ? next : { ...next, minPlayers: n };
}

/** Subgroups beyond the count no longer exist: their members have none. */
export function subgroupsToSave(
  subgroups: Record<string, Subgroup | null>,
  count: number,
): { memberId: string; subgroup: Subgroup }[] {
  const allowed = SUBGROUPS.slice(0, count);
  return Object.entries(subgroups)
    .filter((entry): entry is [string, Subgroup] => entry[1] !== null && allowed.includes(entry[1]))
    .map(([memberId, subgroup]) => ({ memberId, subgroup }));
}
