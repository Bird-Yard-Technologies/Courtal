/*
 * What somebody signed out asked to join, kept in this browser tab while they create an account or sign in, so that
 * it goes on by itself when they are back (COURTAL-422). It is never in the address: a link somebody sends must not
 * join anyone who only opened it.
 */
const KEY = "courtal:join-later";
const LASTS = 60 * 60 * 1000;

/** Remembers it: `what` is the page's own link, such as "g/7KMQ". */
export function rememberJoin(what: string, now = Date.now()) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ what, at: now }));
  } catch {
    // No storage in this browser: they tap Join again.
  }
}

/** Whether they asked to join this in the last hour. True once: it is forgotten here. */
export function takeJoin(what: string, now = Date.now()): boolean {
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (!kept || typeof kept !== "object" || (kept as { what?: unknown }).what !== what) return false;
    sessionStorage.removeItem(KEY);
    const at = (kept as { at?: unknown }).at;
    return typeof at === "number" && now - at < LASTS;
  } catch {
    return false;
  }
}
