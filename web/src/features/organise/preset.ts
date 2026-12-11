import type { Action, CourtStatus } from "./form";

/*
 * Opening Organise with choices already made, from the sheet's URL parameter:
 *   ?sheet=organise:have:tennis:clujana   I have a court, tennis, at Terenuri tenis Clujana (the venue sheet)
 *   ?sheet=organise:find_later:football   Find one later, football (the Courts tab's empty search)
 *   ?sheet=organise:find_later            Find one later, the sport as it is
 * Plain `?sheet=organise` opens the form as it was.
 */

export type OrganisePreset = { court: CourtStatus; sportId?: string; venueId?: string };

/** The sheet entry that opens Organise with these choices. */
export function organiseEntry(preset: OrganisePreset): string {
  return ["organise", preset.court, preset.sportId, preset.sportId && preset.venueId]
    .filter(Boolean)
    .join(":");
}

/** Reads the preset from the sheet's parameter, "have:tennis:clujana". `null` when there is none. */
export function parsePreset(param: string | undefined): OrganisePreset | null {
  if (!param) return null;
  const [court, sportId, venueId] = param.split(":");
  if (court !== "have" && court !== "find_later") return null;
  return { court, sportId: sportId || undefined, venueId: venueId || undefined };
}

/**
 * The form changes that apply a preset, as the prototype's Organise a game here: a new sport resets the
 * format and the players, then the venue's city and the venue are picked.
 */
export function presetActions(preset: OrganisePreset, venueCityId: string): Action[] {
  const actions: Action[] = [];
  if (preset.venueId) actions.push({ type: "city", cityId: venueCityId });
  if (preset.sportId) actions.push({ type: "sport", sportId: preset.sportId });
  actions.push({ type: "court", court: preset.court });
  if (preset.venueId) actions.push({ type: "venue", venueId: preset.venueId });
  return actions;
}
