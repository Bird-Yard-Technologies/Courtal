import type { components } from "@/lib/api/schema";

export type LevelId = components["schemas"]["LevelId"];
export type TimeWindowId = components["schemas"]["TimeWindowId"];

/** A format of a sport, such as Football 6v6, with its positions and how many players each has. */
export type Format = {
  id: string;
  /** The short label in the format picker: "6v6", "Doubles". */
  label: string;
  /** The full name: "Football 6v6". */
  title: string;
  positions: { id: string; count: number }[];
};

export type Sport = { id: string; label: string; defaultFormatId: string; formats: Format[] };

export type Position = {
  /** The label in pickers: "Goalkeeper". */
  label: string;
  /** A generic spot (Players, Right side, Left side) rather than a named position. */
  generic: boolean;
};

export type Venue = { id: string; name: string; short: string; sports: string[]; cityId: string };

/**
 * The reference data the Organise sheet needs, from kit/data/seed.json, with labels in one language. The
 * ids are the ones the API uses (api/CONVENTIONS.md).
 */
export type OrganiseReference = {
  sports: Sport[];
  positions: Record<string, Position>;
  levels: { id: LevelId; label: string }[];
  cities: { id: string; label: string }[];
  venues: Venue[];
  timeWindows: { id: TimeWindowId; label: string; hours: string }[];
};

/** The reference data the Share sheet needs to describe a game, with labels in one language. */
export type ShareReference = {
  /** Position names inside a sentence: "1 goalkeeper", "3 defenders"; "1 portar", "3 fundași". */
  positions: Record<string, { one: string; other: string; generic: boolean }>;
  /** "Intermediate", "Mediu". */
  levels: Record<LevelId, string>;
  /** Time windows inside a sentence: "evening", "seara". */
  timeWindows: Record<TimeWindowId, string>;
  /** Short weekdays, Monday first: "Mon", "Lun". */
  weekdays: string[];
  /** The share apps' SVG icon paths from SHARE_APPS, by lower-case label: "whatsapp", "mail". */
  appIcons: Record<string, string>;
};

/** The reference data Home needs, with labels in one language. */
export type HomeReference = {
  /** The main sport menu, in the seed's order, each with its emoji. "All" is added by Home. */
  sports: { id: string; label: string; emoji: string }[];
  /** City names by id, for the city pill: "Cluj-Napoca". */
  cities: Record<string, string>;
  /** "Intermediate", "Mediu". */
  levels: Record<LevelId, string>;
  /** Short weekdays, Monday first, for the game cards' date tiles: "Wed", "Mie". */
  weekdays: string[];
};

/** The reference data the invite page needs, with labels in one language. */
export type InviteReference = {
  /** "Goalkeeper" in the rows, and "1 goalkeeper", "3 defenders" inside a sentence. */
  positions: Record<string, { label: string; one: string; other: string; generic: boolean }>;
  /** "Intermediate", "Mediu". */
  levels: Record<LevelId, string>;
  /** "Evening" with its hours, "19-23". */
  timeWindows: Record<TimeWindowId, { label: string; hours: string }>;
  /** Short weekdays, Monday first: "Sat", "Sâm". */
  weekdays: string[];
  /** The city the venues are in, for the Google Maps search: "Cluj-Napoca". */
  city: string;
};

/**
 * What the link preview of an invite is written with: the first lines of the seed's invite message
 * (INVITE_TEMPLATES), so the card in WhatsApp reads like the message above it.
 */
export type InvitePreviewReference = {
  /** "{format}, {when} at {time}. Who's in?" */
  fixedTitle: string;
  /** "At {venue}, {level} level." */
  fixedPlace: string;
  /** "{format} this week. Who's in?" */
  laterTitle: string;
  /** "{Level} level." */
  laterLevel: string;
  need: { positions: string; one_spot: string; spots: string; full: string };
  and: string;
  /** Weekdays inside a sentence, Monday first: "Saturday", "sâmbătă". */
  weekdays: string[];
  /** Levels inside a sentence: "intermediate", "mediu". */
  levels: Record<LevelId, string>;
};
