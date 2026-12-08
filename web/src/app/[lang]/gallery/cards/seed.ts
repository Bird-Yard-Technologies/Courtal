import { readFileSync } from "node:fs";
import path from "node:path";

import { cacheLife } from "next/cache";

import type { SportId } from "@/components/cards";

export type SampleGame = {
  id: string;
  sport: SportId;
  title: string;
  venue: string;
  weekday: string;
  day: string;
  time: string;
  /** "Tennis doubles at Terenuri tenis Clujana, Wednesday 9 December, 19:00" */
  label: string;
  spotsTaken: number;
  spotsTotal: number;
  spotsLabel: string;
  level: string;
  organiser: string;
  players: string[];
};

export type SampleVenue = {
  id: string;
  sport: SportId;
  name: string;
  sports: string;
  booking: string;
};

type Seed = {
  SPORTS: Array<{
    id: SportId;
    en: string;
    fm: Array<{ id: string; t: string; p: Array<[string, number]> }>;
  }>;
  LEVELS: Array<{ id: string; en: string }>;
  WEEKDAYS: Array<{ en: string; short: string }>;
  VENUES: Array<{ id: string; name: string; sports: SportId[]; book: "online" | "phone" | "mixed" }>;
  SAMPLE_OPEN_GAMES: Array<{
    id: string;
    sport: SportId;
    fmt: string;
    day: number;
    time: string;
    venue: string;
    level: string;
    org: string;
    players: Array<[string, string, number, number]>;
  }>;
};

/** The prototype's booking badges (badgeOf). */
const BOOKING = { online: "Book online", phone: "Phone only", mixed: "Online and phone" } as const;

/** "Tennis", "Tennis and Football", "Tennis, Padel and Football" */
function listJoin(items: string[]): string {
  return items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/** Today's date in Cluj-Napoca, plus `days`, as a UTC date at midnight. */
function dayFromToday(days: number): Date {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bucharest" })
    .format(new Date())
    .split("-")
    .map(Number);
  return new Date(Date.UTC(y, m - 1, d + days));
}

/**
 * The seed's sample games and venues as the cards show them. Sample days are days from today, so the result
 * is cached for an hour and the dates move with the calendar. The real screens get their games from the API.
 */
export async function loadCardSeed(): Promise<{ games: SampleGame[]; venues: SampleVenue[] }> {
  "use cache";
  cacheLife("hours");
  const file = path.join(process.cwd(), "..", "kit", "data", "seed.json");
  const seed = JSON.parse(readFileSync(file, "utf8")) as Seed;
  const sport = (id: SportId) => seed.SPORTS.find((s) => s.id === id)!;

  const games = seed.SAMPLE_OPEN_GAMES.map((game) => {
    const format = sport(game.sport).fm.find((f) => f.id === game.fmt) ?? sport(game.sport).fm[0];
    const total = format.p.reduce((sum, [, count]) => sum + count, 0);
    const date = dayFromToday(game.day);
    const weekday = seed.WEEKDAYS[(date.getUTCDay() + 6) % 7];
    const month = date.toLocaleString("en-GB", { month: "long", timeZone: "UTC" });
    const day = String(date.getUTCDate());
    return {
      id: game.id,
      sport: game.sport,
      title: format.t,
      venue: game.venue,
      weekday: weekday.short,
      day,
      time: game.time,
      label: `${format.t} at ${game.venue}, ${weekday.en} ${day} ${month}, ${game.time}`,
      spotsTaken: game.players.length,
      spotsTotal: total,
      spotsLabel: `${game.players.length} of ${total}`,
      level: seed.LEVELS.find((level) => level.id === game.level)?.en ?? "",
      organiser: game.org,
      players: game.players.map(([name]) => name),
    };
  });

  const venues = seed.VENUES.map((venue) => ({
    id: venue.id,
    sport: venue.sports[0],
    name: venue.name,
    sports: listJoin(venue.sports.map((id) => sport(id).en)),
    booking: BOOKING[venue.book],
  }));

  return { games, venues };
}
