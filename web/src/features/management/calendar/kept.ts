import type { Draft } from "./BookingPanel";

/** A new booking that was typed and not saved, such as when somebody at the desk asks about another one. */
export type Kept = { draft: Draft; repeats: boolean; until?: string };

const KEY = "courtal:typed-booking";

/**
 * It stays in this tab only, for this venue, so it is there again after a reload or a session that ended
 * (COURTAL-411). Signing out forgets it: a customer's name and number do not stay in the browser.
 */
export function readKept(venueId: string): Kept | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    return saved?.venueId === venueId && saved.kept?.draft ? saved.kept : null;
  } catch {
    return null;
  }
}

export function writeKept(venueId: string, kept: Kept): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ venueId, kept }));
  } catch {
    // Without room or permission to store, it is kept for as long as the calendar is open.
  }
}

export function forgetKept(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was stored either.
  }
}
