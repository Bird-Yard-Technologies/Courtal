import type { GameCardStatus } from "@/components/cards";
import type { SportId } from "@/components/cards/sport-images";
import { format, type Messages } from "@/i18n/messages";
import type { components } from "@/lib/api/schema";
import { bucharestDate, bucharestTime, spokenDate, weekdayIndex } from "@/lib/dates";
import type { Language } from "@/lib/language";
import type { LevelId } from "@/lib/reference";
import { levelText } from "@/features/level/level";

export type OpenGame = components["schemas"]["OpenGame"];
export type MyGame = components["schemas"]["MyGame"];

type Texts = Messages["gameCard"];

/** What a card needs from the reference data: levels by id and short weekdays, Monday first. */
export type CardReference = { levels: Record<LevelId, string>; weekdays: string[] };

/** What a game card shows, in the page's language. */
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

/**
 * Picks the form of a count: "1 game", "3 games"; in Romanian also the form for 20 and more, "20 de meciuri".
 * Each text has `{n}` for the number.
 */
export function plural(
  n: number,
  forms: { one: string; other: string; many: string },
  language: Language,
): string {
  if (n === 1) return forms.one;
  const lastTwo = n % 100;
  const form = language === "ro" && n !== 0 && (lastTwo === 0 || lastTwo >= 20) ? forms.many : forms.other;
  return format(form, { n });
}

const SPORTS: readonly string[] = ["tennis", "football", "padel", "volleyball", "basketball"];

function sportOf(id: string): SportId {
  return (SPORTS.includes(id) ? id : "football") as SportId;
}

function common(
  game: {
    title: string;
    sportId: string;
    venue: { name: string };
    startsAt: string;
    filled: number;
    total: number;
  },
  levelId: LevelId | undefined,
  ref: CardReference,
  t: Texts,
  language: Language,
) {
  const date = bucharestDate(game.startsAt);
  const time = bucharestTime(game.startsAt);
  return {
    label: format(t.cardLabel, {
      title: game.title,
      venue: game.venue.name,
      date: spokenDate(date, language),
      time,
    }),
    sport: sportOf(game.sportId),
    title: game.title,
    venue: game.venue.name,
    weekday: ref.weekdays[weekdayIndex(date)],
    day: String(Number(date.slice(8, 10))),
    time,
    spotsTaken: game.filled,
    spotsTotal: game.total,
    spotsLabel: format(t.spots, { filled: game.filled, total: game.total }),
    level: levelId ? ref.levels[levelId] : "",
  };
}

/** An open game from the API as a card: date tile in Cluj's time, spots, level and the Join tag. */
export function cardContent(game: OpenGame, ref: CardReference, t: Texts, language: Language): CardContent {
  const base = common(game, game.levelId, ref, t, language);
  return {
    ...base,
    level: withSpan(base.level, game.playersLevel ?? null, t, language),
    ...myPlace(game.myStatus, t),
  };
}

/** Your place in a game, as the card's tag. */
function myPlace(
  myStatus: OpenGame["myStatus"],
  t: Texts,
): { status: GameCardStatus; statusLabel: string | undefined } {
  // `to_confirm`: a repeating game kept your spot from last time and you have not confirmed this one yet
  // (decision D8). The card says "Confirm", and the game sheet has the button.
  const status: GameCardStatus =
    myStatus === "accepted"
      ? "in"
      : myStatus === "to_confirm"
        ? "confirm"
        : myStatus === "requested" || myStatus === "signed_up" || myStatus === "reserve"
          ? "pending"
          : myStatus === "organiser"
            ? "organiser"
            : // No place, or this week declined in a group game: the card offers to join.
              // A group game's own labels come with COURTAL-162.
              "join";
  const statusLabel = {
    join: t.join,
    pending: t.pending,
    in: t.in,
    confirm: t.confirm,
    organiser: undefined,
  }[status];
  return { status, statusLabel };
}

/**
 * A game you joined or asked to join, as a card with your place in it (COURTAL-316). Its level is not in the
 * list of your games. A "Find one later" game has no time or court yet, as on your own card for one.
 */
export function joinedCardContent(
  game: MyGame,
  ref: CardReference,
  t: Texts,
  language: Language,
): CardContent {
  const content = game.startsAt
    ? common({ ...game, startsAt: game.startsAt }, undefined, ref, t, language)
    : organisedLaterCardContent(game, {}, "", ref, t, language);
  return { ...content, ...myPlace(game.myStatus, t) };
}

/**
 * "Intermediate, players 2.8 to 3.4" (COURTAL-194): the span of the players' levels next to the game's
 * level, when anyone in the game has one. Facts are separated by commas, never a middle dot.
 */
export function withSpan(
  level: string,
  span: { min: number; max: number } | null,
  t: Texts,
  language: Language,
): string {
  if (!span) return level;
  const players =
    span.min === span.max
      ? format(t.playersAt, { level: levelText(span.min, language) })
      : format(t.playersSpan, { min: levelText(span.min, language), max: levelText(span.max, language) });
  return level ? `${level}, ${players}` : players.charAt(0).toLocaleUpperCase(language) + players.slice(1);
}

/**
 * A game you organise as a card, tagged with the requests waiting ("2 requests"). Without requests the tag
 * says "Every Wed" for a repeating game (`repeats`, COURTAL-92), else "Your game" when `yourGame` is set
 * (the calendar), and is left out otherwise (the list).
 */
export function organisedCardContent(
  game: MyGame & { startsAt: string },
  levelId: LevelId | undefined,
  ref: CardReference,
  t: Texts,
  language: Language,
  { yourGame, repeats = false }: { yourGame: boolean; repeats?: boolean },
): CardContent {
  const content = common(game, levelId, ref, t, language);
  const statusLabel =
    requestsLabel(game.waitingRequests, t, language) ??
    (repeats ? everyLabel(content.weekday, t, language) : yourGame ? t.yourGame : undefined);
  return { ...content, status: "organiser", statusLabel };
}

/**
 * A game of your group waiting for your answer (COURTAL-162): the card says until when you can sign up,
 * "Sign up by Sat 20:00", in Cluj's time.
 */
export function signUpCardContent(
  game: MyGame & { startsAt: string; signUpClosesAt: string },
  ref: CardReference,
  t: Texts,
  language: Language,
): CardContent {
  const closes = bucharestDate(game.signUpClosesAt);
  const when = `${ref.weekdays[weekdayIndex(closes)]} ${bucharestTime(game.signUpClosesAt)}`;
  return {
    ...common(game, undefined, ref, t, language),
    status: "confirm",
    statusLabel: format(t.signUpBy, { when }),
  };
}

/** "Every Wed", "În fiecare mie": Romanian writes weekdays in lower case inside a phrase. */
function everyLabel(weekday: string, t: Texts, language: Language): string {
  return format(t.every, { day: language === "ro" ? weekday.toLocaleLowerCase("ro") : weekday });
}

function requestsLabel(requests: number, t: Texts, language: Language): string | undefined {
  return requests
    ? plural(requests, { one: t.requestsOne, other: t.requestsOther, many: t.requestsMany }, language)
    : undefined;
}

/**
 * A game you organise with "Find one later", which has no time yet, as in the prototype: "Week" on the date
 * tile over the first day it could be on (from today), no time, and "No court yet". Tagged with the requests
 * waiting, if any.
 */
export function organisedLaterCardContent(
  game: MyGame,
  details: { levelId?: LevelId; candidateDays?: readonly string[] },
  today: string,
  ref: CardReference,
  t: Texts,
  language: Language,
): CardContent {
  const days = [...(details.candidateDays ?? [])].sort();
  const first = days.find((day) => day >= today) ?? days[0];
  return {
    label: format(t.cardLabelLater, { title: game.title }),
    sport: sportOf(game.sportId),
    title: game.title,
    venue: t.noCourt,
    weekday: t.week,
    day: first ? String(Number(first.slice(8, 10))) : "",
    time: "",
    spotsTaken: game.filled,
    spotsTotal: game.total,
    spotsLabel: format(t.spots, { filled: game.filled, total: game.total }),
    level: details.levelId ? ref.levels[details.levelId] : "",
    status: "organiser",
    statusLabel: requestsLabel(game.waitingRequests, t, language),
  };
}
