import type { SportId } from "@/components/cards/sport-images";
import { SPORT_IMAGES } from "@/components/cards/sport-images";
import { format, type Messages } from "@/i18n/messages";
import type { components } from "@/lib/api/schema";
import type { Language } from "@/lib/language";
import { plural } from "@/features/games/card";
import { listJoin } from "@/features/share/summary";

export type Venue = components["schemas"]["VenueDetail"];
type Texts = Messages["courts"];

/** The venue sheet's name in the URL: `?sheet=venue:clujana`, or `venue:unirea:football` from a sport filter. */
export const VENUE_SHEET = "venue";

/** The sheet entry for a venue. The sport is the Courts filter's, when it is one the venue hosts. */
export function venueEntry(venue: Pick<Venue, "id" | "sportIds">, sport: string): string {
  return venue.sportIds.includes(sport)
    ? `${VENUE_SHEET}:${venue.id}:${sport}`
    : `${VENUE_SHEET}:${venue.id}`;
}

/** Splits the venue sheet's parameter, "unirea:football", into the venue and the sport. */
export function parseVenueParam(param: string | undefined): { venueId: string; sport: string | null } | null {
  if (!param) return null;
  const [venueId, sport] = param.split(":");
  return venueId ? { venueId, sport: sport || null } : null;
}

/** Lower case without accents, so "faget" finds "Făget", as the API's `q` does. */
export function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("ro");
}

/**
 * The venues for the search and the sport chip, in the API's order. The search looks in the name and the
 * short name and ignores case and accents, as the API's `q` does.
 */
export function filterVenues(venues: readonly Venue[], query: string, sport: string): Venue[] {
  const q = fold(query.trim());
  return venues.filter(
    (v) =>
      (sport === "all" || v.sportIds.includes(sport)) &&
      (!q || fold(v.name).includes(q) || fold(v.shortName).includes(q)),
  );
}

/** The booking badge: "Book online", "Online and phone" or "Phone only". */
export function bookingBadge(venue: Pick<Venue, "bookingMethod">, t: Texts): string {
  return t[venue.bookingMethod];
}

/** "Tennis and Football", in the venue's order. */
export function sportsLine(sportIds: readonly string[], labels: Record<string, string>, t: Texts): string {
  return listJoin(
    sportIds.map((id) => labels[id] ?? id),
    t.and,
  );
}

/** The card's line under the name: the sports, then the address when known, as the prototype does. */
export function venueSubline(venue: Venue, labels: Record<string, string>, t: Texts): string {
  return [sportsLine(venue.sportIds, labels, t), venue.address].filter(Boolean).join(", ");
}

/** "7 venues in Cluj-Napoca". */
export function venueCount(n: number, city: string, t: Texts, language: Language): string {
  return format(plural(n, { one: t.countOne, other: t.countOther, many: t.countMany }, language), { city });
}

/** The empty search's title: "No venue found", or "No tennis venues yet" for a sport chip. */
export function emptyTitle(
  sport: string,
  labels: Record<string, string>,
  t: Texts,
  language: Language,
): string {
  if (sport === "all") return t.noVenue;
  return format(t.noSportVenue, { sport: (labels[sport] ?? sport).toLocaleLowerCase(language) });
}

/** The court image for a venue: the chosen sport's when the venue hosts it, otherwise its first sport's. */
export function venueImageSport(venue: Pick<Venue, "sportIds">, sport: string | null): SportId {
  const id = sport && venue.sportIds.includes(sport) ? sport : venue.sportIds[0];
  return id in SPORT_IMAGES ? (id as SportId) : "tennis";
}

/**
 * The venue sheet's booking button. Online venues open their booking page and phone venues are called;
 * venues that take both open the page, or are called when only the phone is known. A link or number not
 * known yet hides the button rather than show a broken one.
 */
export type BookingAction = { kind: "page"; href: string } | { kind: "call"; href: string } | null;

export function bookingAction(venue: Pick<Venue, "bookingMethod" | "bookingUrl" | "phone">): BookingAction {
  const page = safeUrl(venue.bookingUrl);
  const call = venue.phone?.trim() ? `tel:${venue.phone.replace(/[^\d+]/g, "")}` : null;
  if (venue.bookingMethod === "online") return page ? { kind: "page", href: page } : null;
  if (venue.bookingMethod === "phone") return call ? { kind: "call", href: call } : null;
  if (page) return { kind: "page", href: page };
  return call ? { kind: "call", href: call } : null;
}

/** Only web addresses open from the sheet, never `javascript:` or other schemes. */
function safeUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
  } catch {
    return null;
  }
}

/** The sport Organise a game here starts on: the filter's when the venue hosts it, otherwise its first. */
export function organiseSport(venue: Pick<Venue, "sportIds">, sport: string | null): string {
  return sport && venue.sportIds.includes(sport) ? sport : venue.sportIds[0];
}
