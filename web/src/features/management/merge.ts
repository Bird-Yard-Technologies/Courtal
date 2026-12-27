const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * What to show when a colleague saved the same thing meanwhile (COURTAL-376): what was typed here stays, and
 * everything else is as the colleague left it.
 *
 * @param read what this page started from.
 * @param typed the same, with what was changed here.
 * @param newer how it is now.
 */
export function merged<T extends object>(read: T, typed: T, newer: T): T {
  const next = { ...newer };
  for (const key of Object.keys(typed) as (keyof T)[]) {
    if (!same(read[key], typed[key])) next[key] = typed[key];
  }
  return next;
}
