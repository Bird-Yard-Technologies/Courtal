/*
 * What someone was filling in, kept in this browser so a refresh or the Back button does not lose it
 * (COURTAL-319). Signing out forgets all of it.
 */
const PREFIX = "courtal.draft.";
const MAX_AGE_MS = 7 * 86_400_000;

type Kept = { at: number; userId: string; value: unknown };

/** What this person was filling in, or null when there is nothing, or it is older than a week. */
export function readDraft(name: string, userId: string): unknown {
  try {
    const kept = JSON.parse(window.localStorage.getItem(PREFIX + name) ?? "null") as Partial<Kept> | null;
    if (!kept || kept.userId !== userId || typeof kept.at !== "number") return null;
    return Date.now() - kept.at < MAX_AGE_MS ? (kept.value ?? null) : null;
  } catch {
    // No storage (some private windows), or something else's text under this name.
    return null;
  }
}

/** Keeps what someone is filling in; null forgets it. */
export function keepDraft(name: string, userId: string, value: unknown) {
  try {
    if (value === null) window.localStorage.removeItem(PREFIX + name);
    else {
      const kept: Kept = { at: Date.now(), userId, value };
      window.localStorage.setItem(PREFIX + name, JSON.stringify(kept));
    }
  } catch {
    // See readDraft.
  }
}

/** Forgets everything kept, when someone signs out. */
export function forgetDrafts() {
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith(PREFIX)) window.localStorage.removeItem(key);
    }
  } catch {
    // See readDraft.
  }
}
