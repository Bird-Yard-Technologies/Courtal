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

/** The next page after the venues there; one that is already there stays once. */
export function withVenues(venues: readonly Venue[], page: readonly Venue[]): Venue[] {
  const known = new Set(venues.map((venue) => venue.id));
  return [...venues, ...page.filter((venue) => !known.has(venue.id))];
}

/** The booking badge: "Book online", also for a venue booked in Courtal, "Online and phone" or "Phone only". */
export function bookingBadge(
  venue: Pick<Venue, "bookingMethod"> & Partial<Pick<Venue, "courtBooking">>,
  t: Texts,
): string {
  return venue.courtBooking ? t.online : t[venue.bookingMethod];
}

/** "Tennis and Football", in the venue's order. */
export function sportsLine(sportIds: readonly string[], labels: Record<string, string>, t: Texts): string {
  return listJoin(
    sportIds.map((id) => labels[id] ?? id),
    t.and,
  );
}

/** "2.3 km", "2,3 km": how far the venue is, when the list is sorted by distance. */
export function distanceText(km: number, t: Texts, language: Language): string {
  const number = new Intl.NumberFormat(language === "ro" ? "ro-RO" : "en-GB", { maximumFractionDigits: 1 });
  return format(t.distance, { km: number.format(km) });
}

/**
 * The card's line under the name: the sports, then how far it is when known, then the address when known,
 * as the prototype does. A venue whose sports the team has not filled in yet has none to show (D5).
 */
export function venueSubline(
  venue: Venue,
  labels: Record<string, string>,
  t: Texts,
  language: Language,
): string {
  return [
    sportsLine(venue.sportIds, labels, t),
    venue.distanceKm == null ? null : distanceText(venue.distanceKm, t, language),
    venue.address,
  ]
    .filter(Boolean)
    .join(", ");
}

type InApp = NonNullable<Venue["courtBooking"]>;

/** "5 courts, 3 covered": how many can be booked, and how many are covered when the venue has said. */
export function courtsText(courts: InApp, t: Texts, language: Language): string {
  const { courtCount, coveredCourts } = courts;
  const count = plural(courtCount, { one: t.courtsOne, other: t.courtsOther, many: t.courtsMany }, language);
  if (!coveredCourts) return count;
  return coveredCourts === courtCount && courtCount > 1
    ? format(t.allCovered, { courts: count })
    : format(t.covered, { courts: count, n: coveredCourts });
}

/** "Mon to Fri" and "08:00-22:00": the week's opening hours, with days in a row that have the same ones together. */
export function openingLines(
  hours: InApp["openingHours"],
  weekdays: readonly string[],
  t: Texts,
): { days: string; hours: string }[] {
  const lines: { from: number; to: number; hours: string }[] = [];
  hours.days.forEach((day, i) => {
    const text = day.hours.map((h) => `${h.opensAt}-${h.closesAt}`).join(", ") || t.closed;
    const last = lines.at(-1);
    if (last?.hours === text) last.to = i;
    else lines.push({ from: i, to: i, hours: text });
  });
  return lines.map(({ from, to, hours: text }) => ({
    days:
      from === 0 && to === 6
        ? t.everyDay
        : from === to
          ? weekdays[from]
          : format(t.days, { from: weekdays[from], to: weekdays[to] }),
    hours: text,
  }));
}

/** Whether a list shows a distance worked out from an OpenStreetMap location, which needs its credit (D25). */
export function creditsOpenStreetMap(venues: readonly Venue[]): boolean {
  return venues.some((venue) => venue.distanceKm != null && venue.locationSource === "openstreetmap");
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

/**
 * The sport Organise a game here starts on: the filter's when the venue hosts it, otherwise its first. None
 * for a venue whose sports are not filled in yet: the form keeps its own.
 */
export function organiseSport(venue: Pick<Venue, "sportIds">, sport: string | null): string | undefined {
  return sport && venue.sportIds.includes(sport) ? sport : venue.sportIds[0];
}
