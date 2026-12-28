import { format, type Messages } from "@/i18n/messages";

type Texts = Messages["home"];

/**
 * The part of the day for the greeting, from the hour in Cluj: as the prototype, 12:00 and 18:00 are the turns. The
 * night belongs to the evening before it, not to the morning (COURTAL-386).
 */
export function partOfDay(hour: number): "morning" | "afternoon" | "evening" {
  if (hour < 5) return "evening";
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}

/** "Good afternoon, Iarina", or only "Good afternoon" while the name is not known. */
export function greeting(hour: number, firstName: string | undefined, t: Texts): string {
  const words = t[partOfDay(hour)];
  return firstName ? format(t.greeting, { greeting: words, name: firstName }) : words;
}
