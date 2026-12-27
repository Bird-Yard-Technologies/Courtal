import type { OrganiseReference } from "@/lib/reference";

import { initialState, rowsOf, type OrganiseState } from "./form";

/** A game someone was about to create, and the choices the sheet had been opened with (see preset.ts). */
export type OrganiseDraft = { state: OrganiseState; preset?: string };

export const ORGANISE_DRAFT = "organise";

/**
 * The kept form, as it can be used today: null when its sport or format is gone or it is not a form at all.
 * Days that have passed are not chosen any more.
 */
export function usableDraft(
  reference: OrganiseReference,
  kept: unknown,
  today: string,
): OrganiseDraft | null {
  const { state: found, preset } = (kept ?? {}) as Partial<OrganiseDraft>;
  const sport = reference.sports.find((one) => one.id === found?.sportId);
  if (!found || !sport?.formats.some((one) => one.id === found.formatId)) return null;
  // What a newer version of the form added starts as in a new one.
  const state: OrganiseState = { ...initialState(reference, sport.id, found.cityId), ...found };
  if (!Array.isArray(state.slots) || state.slots.length !== rowsOf(reference, state).length) return null;
  if (!Array.isArray(state.days) || typeof state.notes !== "string") return null;
  return {
    preset,
    state: {
      ...state,
      day: state.day && state.day >= today ? state.day : null,
      days: state.days.filter((day) => day >= today),
      adding: null,
      draft: "",
    },
  };
}

/** Whether anything was chosen or typed, compared with an empty form of the same sport and city. */
export function isFilledIn(reference: OrganiseReference, state: OrganiseState): boolean {
  return JSON.stringify(initialState(reference, state.sportId, state.cityId)) !== JSON.stringify(state);
}
