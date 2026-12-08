import type { Language } from "@/lib/language";

import en from "./en.json";
import ro from "./ro.json";

/**
 * Every user-facing text, per language (decision D4). The English file has the prototype's wording; the
 * Romanian one has the same keys, and TypeScript fails the build when one is missing.
 */
export type Messages = typeof en;

const MESSAGES: Record<Language, Messages> = { en, ro };

export function messagesFor(language: Language): Messages {
  return MESSAGES[language];
}

/**
 * Fills the `{name}` placeholders of a text: format("Connected to {name}.", { name: "API" }). A
 * placeholder with no value is left as it is, so a missing value shows up instead of vanishing.
 */
export function format(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}
