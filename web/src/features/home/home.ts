import type { GameCardStatus } from "@/components/cards";
import type { SportId } from "@/components/cards/sport-images";
import { format, type Messages } from "@/i18n/messages";
import type { components } from "@/lib/api/schema";
import { bucharestDate, bucharestTime, spokenDate, weekdayIndex } from "@/lib/dates";
import type { Language } from "@/lib/language";
import type { HomeReference } from "@/lib/reference";

export type OpenGame = components["schemas"]["OpenGame"];

type Texts = Messages["home"];

/** The part of the day for the greeting, from the hour in Cluj: as the prototype, 12:00 and 18:00 are the turns. */
export function partOfDay(hour: number): "morning" | "afternoon" | "evening" {
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}

/** "Good afternoon, Iarina", or only "Good afternoon" while the name is not known. */
export function greeting(hour: number, firstName: string | undefined, t: Texts): string {
  const words = t[partOfDay(hour)];
  return firstName ? format(t.greeting, { greeting: words, name: firstName }) : words;
}

/** What a game card shows for one open game, in the page's language. */
export type CardContent = {
  label: string;
  sport: SportId;
  title: string;
  venue: string;
  weekday: string;
  day: string;
  time: string;
  spotsTaken: number;
  spotsTotal: number;
  spotsLabel: string;
  level: string;
  status: GameCardStatus;
  statusLabel?: string;
};

const SPORTS: readonly string[] = ["tennis", "football", "padel", "volleyball", "basketball"];

/** Turns an open game from the API into a game card: date tile, spots, level and the Join tag. */
export function cardContent(game: OpenGame, ref: HomeReference, t: Texts, language: Language): CardContent {
  const date = bucharestDate(game.startsAt);
  const time = bucharestTime(game.startsAt);
  const status: GameCardStatus =
    game.myStatus === "accepted"
      ? "in"
      : game.myStatus === "requested"
        ? "pending"
        : (game.myStatus ?? "join");
  const statusLabel = { join: t.join, pending: t.pending, in: t.in, organiser: undefined }[status];
  return {
    label: format(t.cardLabel, {
      title: game.title,
      venue: game.venue.name,
      date: spokenDate(date, language),
      time,
    }),
    sport: (SPORTS.includes(game.sportId) ? game.sportId : "football") as SportId,
    title: game.title,
    venue: game.venue.name,
    weekday: ref.weekdays[weekdayIndex(date)],
    day: String(Number(date.slice(8, 10))),
    time,
    spotsTaken: game.filled,
    spotsTotal: game.total,
    spotsLabel: format(t.spots, { filled: game.filled, total: game.total }),
    level: ref.levels[game.levelId],
    status,
    statusLabel,
  };
}
