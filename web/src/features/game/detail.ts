import type { SportId } from "@/components/cards/sport-images";
import { levelText } from "@/features/level/level";
import { format, type Messages } from "@/i18n/messages";
import type { components } from "@/lib/api/schema";
import { bucharestDate, bucharestTime, dateInText, longDate, nextDay, shortDate } from "@/lib/dates";
import type { Language } from "@/lib/language";

import { plural } from "../games/card";

import type { GameSheetReference } from "./reference";

export type GameDetail = components["schemas"]["GameDetail"];
export type PlayerSummary = components["schemas"]["PlayerSummary"];
export type PlayerProfile = components["schemas"]["PlayerProfile"];
export type MyStatus = GameDetail["myStatus"];

type Texts = Messages["gameSheet"];

const SPORTS: readonly string[] = ["tennis", "football", "padel", "volleyball", "basketball"];

/** The sport's court image; football for a sport without one. */
export function sportImage(sportId: string): SportId {
  return (SPORTS.includes(sportId) ? sportId : "football") as SportId;
}

/** "Today", "Tomorrow" or the date as the prototype's dayTag writes it, with `other` for the rest. */
export function dayName(date: string, today: string, t: Texts, other: string): string {
  if (date === today) return t.today;
  if (date === nextDay(today)) return t.tomorrow;
  return other;
}

/** The hero's tag: "Thu 3 Dec, 20:30", "Today, 19:30". Empty for a game without a time. */
export function heroDate(game: GameDetail, t: Texts, language: Language, today: string): string {
  if (!game.startsAt) return "";
  const date = bucharestDate(game.startsAt);
  return `${dayName(date, today, t, shortDate(date, language))}, ${bucharestTime(game.startsAt)}`;
}

/** "When": "Thursday 3 Dec, 20:30-22:00", "Tomorrow, 19:00-20:30", or "Players pick a time". */
export function whenText(game: GameDetail, t: Texts, language: Language, today: string): string {
  if (!game.startsAt) return t.playersPickTime;
  const date = bucharestDate(game.startsAt);
  const end = game.endsAt ? `-${bucharestTime(game.endsAt)}` : "";
  return `${dayName(date, today, t, longDate(date, language))}, ${bucharestTime(game.startsAt)}${end}`;
}

/** Whether it has started: from then on nobody can come in any more, as the API decides it. */
export function hasStarted(game: Pick<GameDetail, "startsAt">, now: Date | null): boolean {
  return !!now && !!game.startsAt && Date.parse(game.startsAt) <= now.getTime();
}

/** Whether its sheet offers a way in: I am not in it yet, and nothing closed it. */
export function canStillJoin(game: GameDetail): boolean {
  return (
    (!game.myStatus || game.myStatus === "to_confirm") && game.status === "scheduled" && game.spotsOpen > 0
  );
}

/** Every spot in the game: the players in it (organiser and friends added by name included) and the free ones. */
export function totalSpots(game: GameDetail): number {
  // Who left after the late time is still listed for the organiser, but holds no spot (COURTAL-192).
  return game.players.filter((player) => !player.leftLate).length + game.spotsOpen;
}

/** A time of day as the players picked it: "Sat 12 Dec, evening". */
export function timeLabel(
  time: { day: string; timeWindowId: string },
  ref: GameSheetReference,
  language: Language,
): string {
  return `${shortDate(time.day, language)}, ${ref.timeWindows[time.timeWindowId] ?? ""}`;
}

/** The four boxes under the hero: When, Format, Level, Spots open. */
export function infoGrid(
  game: GameDetail,
  ref: GameSheetReference,
  t: Texts,
  language: Language,
  today: string,
): { key: string; label: string; value: string }[] {
  return [
    { key: "when", label: t.when, value: whenText(game, t, language, today) },
    { key: "format", label: t.format, value: game.title },
    { key: "level", label: t.level, value: levelLabel(game.levelId, ref) },
    {
      key: "spots",
      label: t.spotsOpen,
      value: format(t.spots, { open: game.spotsOpen, total: totalSpots(game) }),
    },
  ];
}

export function levelLabel(levelId: string | null | undefined, ref: GameSheetReference): string {
  return ref.levels.find((level) => level.id === levelId)?.label ?? "";
}

/**
 * A player's level in the game's sport, as other players read it: "Level 3.9" from the sport's survey, or
 * "Unleveled" without one (decisions D7 and D24). What they set before the surveys is not a level.
 */
export function playerLevel(level: number | null | undefined, t: Texts, language: Language): string {
  return level == null ? t.unleveled : format(t.levelNumber, { level: levelText(level, language) });
}

/** Whether the venue moved the game's court, so that it no longer starts or ends with the game. */
export function courtMoved(
  game: Pick<GameDetail, "startsAt" | "endsAt">,
  court: { startsAt: string; endsAt: string },
): boolean {
  const same = (a: string | null | undefined, b: string) => !!a && Date.parse(a) === Date.parse(b);
  return !same(game.startsAt, court.startsAt) || !same(game.endsAt, court.endsAt);
}

/** The prototype's Google Maps search: the venue's name and the city. */
export function mapsUrl(venueName: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${venueName}, Cluj-Napoca`)}`;
}

/**
 * The game's calendar file, for Add to calendar (COURTAL-203): for the organiser and the players with a spot,
 * as on the invite page. Null for anyone else, a game without a time, and one that was cancelled or is over.
 */
export function calendarUrl(
  game: Pick<GameDetail, "id" | "status" | "startsAt" | "myStatus">,
): string | null {
  const playing = game.myStatus === "accepted" || game.myStatus === "organiser";
  return playing && game.startsAt && game.status === "scheduled"
    ? `/api/v1/games/${game.id}/calendar.ics`
    : null;
}

/** The positions you can pick, with how many are open; only those with a free spot. */
export function pickablePositions(
  game: GameDetail,
  ref: GameSheetReference,
): { positionId: string; label: string; open: number }[] {
  if (!game.positionsEnabled) return [];
  // In a group's game a member may sign up for a full position too, and waits among its reserves.
  // Outside a group a full one can be waited for (COURTAL-424).
  const group = !!game.signUp || takesWaiting(game);
  return game.openPositions.flatMap(({ positionId, open }) =>
    positionId && (open > 0 || group)
      ? [{ positionId, label: ref.positions[positionId]?.label ?? positionId, open }]
      : [],
  );
}

/** Whether a full game or position of it can be waited for (COURTAL-424): outside a group, with a time. */
export function takesWaiting(game: GameDetail): boolean {
  return (
    !game.groupId && !game.myStatus && game.status === "scheduled" && !!game.startsAt && !game.turnedDown
  );
}

/** Whether the button waits for a spot instead of asking for one: the game is full, or the picked position is. */
export function waits(game: GameDetail, picked: string | null): boolean {
  // Without a single position open to everyone there is nothing to wait for.
  if (!takesWaiting(game) || !game.openPositions.length) return false;
  if (game.spotsOpen <= 0) return true;
  return !!picked && game.openPositions.some((p) => p.positionId === picked && p.open <= 0);
}

/**
 * Why nobody can ask to join this game, in words for the bottom of the sheet: it was cancelled, it is over,
 * it is full, or it has no time yet. `null` when it takes requests.
 */
export function closedNote(game: GameDetail, t: Texts): string | null {
  if (game.status === "cancelled") return t.gameCancelled;
  if (game.status !== "scheduled") return t.gamePast;
  if (game.turnedDown) return t.declined;
  if (game.spotsOpen <= 0) return t.gameFull;
  if (!game.startsAt) return t.timeNotSet;
  return null;
}

/**
 * Whether you choose a position before asking: only in games with positions that still take requests,
 * before you have asked.
 */
export function showsPicker(game: GameDetail, t: Texts): boolean {
  // A group's game (COURTAL-162): while sign-up is open or decided, before you answer or after "Not this week".
  if (game.signUp && game.myStatus !== "organiser") {
    return (
      game.positionsEnabled &&
      game.status === "scheduled" &&
      game.signUp.state !== "not_open" &&
      (!game.myStatus || game.myStatus === "declined_week")
    );
  }
  return game.positionsEnabled && !game.myStatus && (closedNote(game, t) === null || waits(game, null));
}

/** "Sat 12 Dec, 20:00", in Cluj's time, for the sign-up times of a group's game. Always inside a sentence. */
export function whenAt(timestamp: string, t: Texts, language: Language): string {
  return format(t.whenAt, {
    date: dateInText(bucharestDate(timestamp), language),
    time: bucharestTime(timestamp),
  });
}

/** Whether leaving now counts as a late cancellation: after the group's late time (COURTAL-162). */
export function leavingIsLate(game: GameDetail, now: number): boolean {
  if (game.signUp) return Date.parse(game.signUp.lateAfter) <= now;
  // A game outside a group: its own late time, so many hours before the start (COURTAL-192).
  if (game.lateCancelHours && game.startsAt) {
    return Date.parse(game.startsAt) - game.lateCancelHours * 3_600_000 <= now;
  }
  return false;
}

/** "1 open", "3 open": how many spots a position has left. */
export function openCount(n: number, t: Texts, language: Language): string {
  return plural(n, { one: t.openOne, other: t.openOther, many: t.openMany }, language);
}

/** The main button: "Ask to join as goalkeeper", "Ask to join", or "Pick a position first". */
export function askLabel(
  game: GameDetail,
  picked: string | null,
  ref: GameSheetReference,
  t: Texts,
): { label: string; ready: boolean } {
  const wait = waits(game, picked);
  if (!game.positionsEnabled) return { label: wait ? t.wait : t.ask, ready: true };
  if (!picked) return { label: t.pickFirst, ready: false };
  if (wait) {
    return {
      label: format(t.waitAs, { position: ref.positions[picked]?.inSentence ?? picked }),
      ready: true,
    };
  }
  return { label: format(t.askAs, { position: ref.positions[picked]?.inSentence ?? picked }), ready: true };
}

/** The picked position, if it is still one you can pick. */
export function validPick(game: GameDetail, picked: string | null, ref: GameSheetReference): string | null {
  return picked && pickablePositions(game, ref).some((p) => p.positionId === picked) ? picked : null;
}

/**
 * The position picked for you before you pick one (COURTAL-195): the one you prefer in the game's sport,
 * when it has a free spot. A full one of a group's game is left for you to choose.
 */
export function preferredPick(
  game: GameDetail,
  mySports: readonly components["schemas"]["MySport"][],
  ref: GameSheetReference,
): string | null {
  const preferred = mySports.find((sport) => sport.sportId === game.sportId)?.preferredPositionId;
  const open = pickablePositions(game, ref).some((p) => p.positionId === preferred && p.open > 0);
  return preferred && open ? preferred : null;
}

export type PlayerRow = {
  key: string;
  userId: string | null;
  name: string;
  initial: string;
  /** Their photo, when you may see it (decision D29, Q3). */
  photo: string | null;
  tone: "player" | "you" | "organiser";
  /** "Intermediate, 27 games", or "27 games" when the player has not set a level (D3). Empty for a guest. */
  sub: string;
  /** The position, in games with several. */
  position: string;
  /** "player" opens their profile, "you" opens your Profile tab, "none" for a friend added by name. */
  opens: "player" | "you" | "none";
};

export function gamesCount(n: number, t: Texts, language: Language): string {
  return plural(n, { one: t.gamesOne, other: t.gamesOther, many: t.gamesMany }, language);
}

/**
 * The players under "Organised by {name}", in the API's order (organiser first), as the prototype lists
 * them: the organiser in green as "{name}, organiser", you in Abyss as "You", the others in Fresh.
 */
export function playerRows(
  game: GameDetail,
  myId: string | undefined,
  ref: GameSheetReference,
  t: Texts,
  language: Language,
): PlayerRow[] {
  // Positions are only on in formats with more than one (the Organise sheet's switch).
  const withPositions = game.positionsEnabled;
  return game.players.map((player, index) => {
    const isMe = !!myId && player.userId === myId;
    const games = gamesCount(player.gamesPlayed, t, language);
    return {
      key: player.userId ?? `guest-${index}`,
      userId: player.userId,
      name: isMe
        ? t.you
        : player.organiser
          ? format(t.organiser, { name: player.firstName })
          : player.firstName,
      initial: player.initial,
      photo: player.avatarUrl,
      tone: isMe ? "you" : player.organiser ? "organiser" : "player",
      // A friend added by name has no account, so no level or games to show.
      sub: player.guest ? "" : format(t.levelGames, { level: playerLevel(player.level, t, language), games }),
      position: withPositions && player.positionId ? (ref.positions[player.positionId]?.label ?? "") : "",
      opens: isMe ? "you" : player.userId ? "player" : "none",
    };
  });
}

/** What the player sheet says under the level: "Usually plays defender", or "40 games on Courtal". */
export function positionLine(
  profile: PlayerProfile,
  ref: GameSheetReference,
  t: Texts,
  language: Language,
): string {
  const position = profile.preferredPositionId ? ref.positions[profile.preferredPositionId] : undefined;
  if (position) return format(t.usuallyPlays, { position: position.inSentence });
  return plural(
    profile.gamesPlayed,
    { one: t.onCourtalOne, other: t.onCourtalOther, many: t.onCourtalMany },
    language,
  );
}

/**
 * What to say when a join, cancel or leave fails with a problem type (api/openapi.yaml: askToJoin,
 * JoinConflict and leaveGame). `null` when there is nothing to say: the sheet loads the game again and
 * shows how things are, such as a request you already have or one that is already gone.
 */
export function problemMessage(type: string | undefined, fallback: string, t: Texts): string | null {
  const name = type?.split("/").pop();
  switch (name) {
    case "already-joined":
    case "nothing-to-cancel":
      return null;
    case "position-full":
      return t.positionFull;
    case "game-full":
      return t.gameFull;
    case "game-cancelled":
      return t.gameCancelled;
    case "game-past":
      return t.gamePast;
    case "request-declined":
      return t.declined;
    case "spot-free":
      return t.spotFree;
    case "time-not-set":
      return t.timeNotSet;
    default:
      return fallback;
  }
}

/**
 * The spots offered to you that the game sheet shows (COURTAL-164), and whether one can still be taken:
 * without those someone else took, and with those that ended, which stay as a plain line also once the
 * game no longer lists them. The organiser has none.
 */
export function spotOffers(
  game: GameDetail,
  mine: boolean,
  lost: readonly string[],
  ended: readonly GameDetail["mySpotOffers"][number][],
): { offers: GameDetail["mySpotOffers"]; offering: boolean } {
  if (mine) return { offers: [], offering: false };
  // Older answers may lack the field: no offers then.
  const listed = (game.mySpotOffers ?? []).filter((offer) => !lost.includes(offer.id));
  const gone = ended.filter((offer) => offer.gameId === game.id && !listed.some((o) => o.id === offer.id));
  // Two free spots of one position are one card: taking it gets either (COURTAL-428).
  const offers = [...listed, ...gone].filter(
    (offer, i, all) => all.findIndex((o) => o.positionId === offer.positionId) === i,
  );
  return { offers, offering: offers.some((offer) => !ended.some((e) => e.id === offer.id)) };
}
