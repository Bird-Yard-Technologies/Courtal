/**
 * What other players see of a name somebody typed: its first word, with an initial or a number that tells two people
 * apart ("Andrei P."). The server decides (`PublicName.java`); this says it while the name is typed (COURTAL-400).
 */
export function publicName(typed: string): string {
  const name = typed.replace(/\s+/g, " ").trim();
  return /^\S+(?: (?:\p{L}\.?|\d{1,3})(?!\S))?/u.exec(name)?.[0] ?? "";
}

/** Whether other players see less than what was typed. */
export const isShortened = (typed: string) => publicName(typed) !== typed.replace(/\s+/g, " ").trim();
