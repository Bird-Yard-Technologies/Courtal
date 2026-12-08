/** The languages every screen is written in (decision D4). */
export const LANGUAGES = ["ro", "en"] as const;

export type Language = (typeof LANGUAGES)[number];

/** The language for anyone whose browser is not set to Romanian. */
export const DEFAULT_LANGUAGE: Language = "en";

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);
}

/**
 * Picks the website language from the browser's `Accept-Language` header (decision D4): Romanian when the
 * browser's first language is Romanian, otherwise English.
 */
export function pickLanguage(acceptLanguage: string | null | undefined): Language {
  const first = (acceptLanguage ?? "")
    .split(",")
    .map((part, index) => {
      const [tag = "", ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const weight = q ? Number(q.slice(2)) : 1;
      return { tag: tag.trim().toLowerCase(), weight: Number.isFinite(weight) ? weight : 0, index };
    })
    .filter((entry) => entry.tag && entry.tag !== "*" && entry.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.index - b.index)[0];

  return first?.tag.split("-")[0] === "ro" ? "ro" : DEFAULT_LANGUAGE;
}
