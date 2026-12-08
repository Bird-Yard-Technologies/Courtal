/** The languages every screen is written in (decision D4). */
export type Language = "ro" | "en";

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

  return first?.tag.split("-")[0] === "ro" ? "ro" : "en";
}
