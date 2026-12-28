import { browserApi } from "@/lib/api/browser";
import type { ApiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

export type ManagedVenue = components["schemas"]["ManagedVenue"];

/**
 * The signed-in person's venue:
 * - ready: `venue` is it, with its courts, hours and rules;
 * - none: the account manages no venue, or no longer does (403);
 * - signed-out: there is no session any more (401);
 * - failed: the API could not be reached.
 */
export type VenueAnswer =
  { status: "ready"; venue: ManagedVenue } | { status: "none" | "signed-out" | "failed" };

const CHANGED = "courtal:venue";

/** The backend said that something is not as this page has it: the access or a court is gone (COURTAL-410). */
export const lookAtVenueAgain = () => window.dispatchEvent(new Event(CHANGED));

export function onLookAgain(look: () => void): () => void {
  window.addEventListener(CHANGED, look);
  return () => window.removeEventListener(CHANGED, look);
}

export async function loadVenue(api: ApiClient = browserApi()): Promise<VenueAnswer> {
  try {
    const { data, response } = await api.GET("/api/v1/management/venue");
    if (data) return { status: "ready", venue: data };
    if (response.status === 403) return { status: "none" };
    return { status: response.status === 401 ? "signed-out" : "failed" };
  } catch {
    return { status: "failed" };
  }
}
