import type { TimeWindowId } from "@/lib/reference";

import { LENGTHS, type Action, type CourtStatus, type LengthMinutes, type VenueFacts } from "./form";

/*
 * Opening Organise with choices already made, from the sheet's URL parameter:
 *   ?sheet=organise:have:tennis:clujana   I have a court, tennis, at Terenuri tenis Clujana (the venue sheet)
 *   ?sheet=organise:have::baza            I have a court, at a venue whose sports are not filled in yet
 *   ?sheet=organise:have:tennis:enjoy:2026-12-12:19.00-60
 *                                         On a court I booked there: that day, start and length (a booking's sheet)
 *   ?sheet=organise:find_later:football   Find one later, football (the Courts tab's empty search)
 *   ?sheet=organise:find_later            Find one later, the sport as it is
 *   ?sheet=organise:find_later:tennis::2026-12-12.2026-12-14:evening.morning
 *                                         Find one later, tennis, on those days and in those time windows
 *                                         ("Organise it yourself" on a Find a match request with no match)
 *   ?sheet=organise:have:tennis::::<group id>
 *                                         For a group of mine (its sheet, while it has no game planned)
 * Plain `?sheet=organise` opens the form as it was.
 */

export type OrganisePreset = {
  court: CourtStatus;
  sportId?: string;
  venueId?: string;
  /** "Find one later": the days, "YYYY-MM-DD", and the time windows players pick from. */
  days?: string[];
  windows?: TimeWindowId[];
  /** "I have a court": when it is booked, "19:00" for that many minutes, on the one day in `days`. */
  slot?: { time: string; lengthMinutes: LengthMinutes };
  /** "I have a court": the group of mine it is for. */
  groupId?: string;
};

const WINDOWS: readonly string[] = ["anytime", "morning", "midday", "afternoon", "evening"];
const SLOT = /^([01]\d|2[0-3])\.(00|30)-(\d{2,3})$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The sheet entry that opens Organise with these choices. */
export function organiseEntry(preset: OrganisePreset): string {
  const parts = [
    "organise",
    preset.court,
    preset.sportId ?? "",
    preset.venueId ?? "",
    (preset.days ?? []).join("."),
    preset.slot
      ? `${preset.slot.time.replace(":", ".")}-${preset.slot.lengthMinutes}`
      : (preset.windows ?? []).join("."),
    preset.groupId ?? "",
  ];
  // No empty parts at the end: "organise:find_later:football", not "organise:find_later:football:::".
  while (parts.at(-1) === "") parts.pop();
  return parts.join(":");
}

/** Reads the preset from the sheet's parameter, "have:tennis:clujana". `null` when there is none. */
export function parsePreset(param: string | undefined): OrganisePreset | null {
  if (!param) return null;
  const [court, sportId, venueId, days, windows, groupId] = param.split(":");
  if (court !== "have" && court !== "find_later") return null;
  const preset: OrganisePreset = { court, sportId: sportId || undefined, venueId: venueId || undefined };
  // Only what the form can hold: real-looking dates and the seed's windows.
  const pickedDays = (days ?? "").split(".").filter((day) => DAY.test(day));
  const pickedWindows = (windows ?? "").split(".").filter((w) => WINDOWS.includes(w)) as TimeWindowId[];
  if (pickedDays.length) preset.days = pickedDays;
  if (pickedWindows.length) preset.windows = pickedWindows;
  if (groupId && court === "have") preset.groupId = groupId;
  const slot = court === "have" && pickedDays.length === 1 ? SLOT.exec(windows ?? "") : null;
  const length = Number(slot?.[3]) as LengthMinutes;
  if (slot && LENGTHS.includes(length)) {
    preset.slot = { time: `${slot[1]}:${slot[2]}`, lengthMinutes: length };
  }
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
  if (preset.groupId) actions.push({ type: "group", groupId: preset.groupId });
  if (preset.court === "find_later" && (preset.days || preset.windows)) {
    actions.push({ type: "later", days: preset.days ?? [], windows: preset.windows ?? [] });
  }
  if (preset.court === "have" && preset.slot && preset.days) {
    actions.push({ type: "slot", day: preset.days[0], ...preset.slot, bookCourt: false });
  }
  return actions;
}
