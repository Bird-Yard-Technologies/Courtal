import type { TimeWindowId } from "@/lib/reference";

import type { Action, CourtStatus, VenueFacts } from "./form";

/*
 * Opening Organise with choices already made, from the sheet's URL parameter:
 *   ?sheet=organise:have:tennis:clujana   I have a court, tennis, at Terenuri tenis Clujana (the venue sheet)
 *   ?sheet=organise:have::baza            I have a court, at a venue whose sports are not filled in yet
 *   ?sheet=organise:find_later:football   Find one later, football (the Courts tab's empty search)
 *   ?sheet=organise:find_later            Find one later, the sport as it is
 *   ?sheet=organise:find_later:tennis::2026-12-12.2026-12-14:evening.morning
 *                                         Find one later, tennis, on those days and in those time windows
 *                                         ("Organise it yourself" on a Find a match request with no match)
 * Plain `?sheet=organise` opens the form as it was.
 */

export type OrganisePreset = {
  court: CourtStatus;
  sportId?: string;
  venueId?: string;
  /** "Find one later": the days, "YYYY-MM-DD", and the time windows players pick from. */
  days?: string[];
  windows?: TimeWindowId[];
};

const WINDOWS: readonly string[] = ["anytime", "morning", "midday", "afternoon", "evening"];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The sheet entry that opens Organise with these choices. */
export function organiseEntry(preset: OrganisePreset): string {
  const parts = [
    "organise",
    preset.court,
    preset.sportId ?? "",
    preset.venueId ?? "",
    (preset.days ?? []).join("."),
    (preset.windows ?? []).join("."),
  ];
  // No empty parts at the end: "organise:find_later:football", not "organise:find_later:football:::".
  while (parts.at(-1) === "") parts.pop();
  return parts.join(":");
}

/** Reads the preset from the sheet's parameter, "have:tennis:clujana". `null` when there is none. */
export function parsePreset(param: string | undefined): OrganisePreset | null {
  if (!param) return null;
  const [court, sportId, venueId, days, windows] = param.split(":");
  if (court !== "have" && court !== "find_later") return null;
  const preset: OrganisePreset = { court, sportId: sportId || undefined, venueId: venueId || undefined };
  // Only what the form can hold: real-looking dates and the seed's windows.
  const pickedDays = (days ?? "").split(".").filter((day) => DAY.test(day));
  const pickedWindows = (windows ?? "").split(".").filter((w) => WINDOWS.includes(w)) as TimeWindowId[];
  if (pickedDays.length) preset.days = pickedDays;
  if (pickedWindows.length) preset.windows = pickedWindows;
  return preset;
}

/**
 * The form changes that apply a preset, as the prototype's Organise a game here: a new sport resets the
 * format and the players, then the venue's city and the venue are picked, once the venue is known. Days and
 * time windows replace the ones the form had.
 */
export function presetActions(preset: OrganisePreset, venue?: VenueFacts | null): Action[] {
  const actions: Action[] = [];
  if (preset.venueId && venue) actions.push({ type: "city", cityId: venue.cityId });
  if (preset.sportId) actions.push({ type: "sport", sportId: preset.sportId });
  actions.push({ type: "court", court: preset.court });
  if (preset.venueId && venue) actions.push({ type: "venue", venueId: preset.venueId, ...venue });
  if (preset.court === "find_later" && (preset.days || preset.windows)) {
    actions.push({ type: "later", days: preset.days ?? [], windows: preset.windows ?? [] });
  }
  return actions;
}
