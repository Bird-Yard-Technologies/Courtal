import { format, type Messages } from "@/i18n/messages";
import type { components } from "@/lib/api/schema";
import { bucharestDate, bucharestTime, shortDate } from "@/lib/dates";
import type { Language } from "@/lib/language";

import { plural } from "../games/card";

import { dayName, levelLabel, playerLevel, totalSpots, type GameDetail, type PlayerSummary } from "./detail";
import type { GameSheetReference } from "./reference";
import { whenRepeating, type Series } from "./series";

export type JoinRequest = components["schemas"]["JoinRequest"];
export type MemberAction = components["schemas"]["MemberAction"];

type Texts = Messages["gameSheet"];

/** Whether the sheet shows the game as its organiser sees it (screenshot 16-organiser). */
export function isMine(game: GameDetail): boolean {
  return game.myStatus === "organiser";
}

/** "When" as the prototype's organiser sheet writes it: "Today, 19:00-20:30", "Sat 5 Dec, 19:00-20:30". */
function whenText(game: GameDetail, t: Texts, language: Language, today: string): string {
  if (!game.startsAt) return t.playersPickTime;
  const date = bucharestDate(game.startsAt);
  const end = game.endsAt ? `-${bucharestTime(game.endsAt)}` : "";
  return `${dayName(date, today, t, shortDate(date, language))}, ${bucharestTime(game.startsAt)}${end}`;
}

/**
 * The four boxes under the hero: When, Format, Level, Players ("3 of 12"). With `repeat`, When is the
 * prototype's "Every Wednesday, 19:00-20:30" or "Every other Wednesday, ...".
 */
export function organiserInfo(
  game: GameDetail,
  ref: GameSheetReference,
  t: Texts,
  language: Language,
  today: string,
  repeat: Series["repeat"] | null = null,
): { key: string; label: string; value: string }[] {
  const when =
    repeat && game.startsAt
      ? whenRepeating({ startsAt: game.startsAt, endsAt: game.endsAt }, repeat, t, language)
      : whenText(game, t, language, today);
  return [
    { key: "when", label: t.when, value: when },
    { key: "format", label: t.format, value: game.title },
    { key: "level", label: t.level, value: levelLabel(game.levelId, ref) },
    {
      key: "players",
      label: t.players,
      value: format(t.filledOf, { filled: game.players.length, total: totalSpots(game) }),
    },
  ];
}

/** "Private", or "Open to everyone" when strangers can ask to join. */
export function visibilityLabel(game: GameDetail, t: Texts): string {
  return game.openToEveryone ? t.openToEveryone : t.private;
}

/** The position's name in a list: "Goalkeeper", or "Player" in a game without positions. */
function positionName(
  game: GameDetail,
  positionId: string | null | undefined,
  ref: GameSheetReference,
  t: Texts,
): string {
  if (!game.positionsEnabled || !positionId) return t.player;
  return ref.positions[positionId]?.label ?? t.player;
}

export type RequestRow = {
  membershipId: string;
  userId: string | null;
  name: string;
  initial: string;
  photo: string | null;
  /** "Goalkeeper, intermediate", "Player, beginner", or "No spot left" when the position filled up. */
  sub: string;
  /**
   * What helps the organiser decide (COURTAL-194), each on its own line: the level's band from the survey,
   * the games played, the preferred position, and in a game for two the organiser's own level.
   */
  lines: string[];
  /** False when the position is full: the row then offers only Decline. */
  canAccept: boolean;
};

/** The level bands of docs/level-survey.md, from 0, 1, 2 and so on up to 6: "New to the sport" to "Elite". */
export function bandName(level: number, t: Texts): string {
  const from = Math.min(6, Math.max(0, Math.floor(level + 1e-9)));
  return t.bands[String(from) as keyof Texts["bands"]];
}

/** "Want to join": the requests waiting, oldest first as the API sends them. */
export function requestRows(
  game: GameDetail,
  ref: GameSheetReference,
  t: Texts,
  language: Language,
): RequestRow[] {
  return (game.requests ?? []).map((request) => {
    const full = request.positionFull === true;
    const position = positionName(game, request.positionId, ref, t);
    // The prototype writes the level in lower case after the position.
    const level = playerLevel(request.player.level, t, language).toLocaleLowerCase(language);
    const player = request.player;
    const preferred = player.preferredPositionId ? ref.positions[player.preferredPositionId] : undefined;
    const lines = [
      player.level == null ? null : format(t.requestBand, { band: bandName(player.level, t) }),
      player.gamesPlayed > 0
        ? plural(player.gamesPlayed, { one: t.playedOne, other: t.playedOther, many: t.playedMany }, language)
        : t.playedNone,
      preferred ? format(t.usuallyPlays, { position: preferred.inSentence }) : null,
      // In a game for two, the organiser compares with their own level.
      totalSpots(game) === 2
        ? format(t.yourLevel, {
            level: playerLevel(game.organiser.level, t, language).toLocaleLowerCase(language),
          })
        : null,
    ].filter((line): line is string => line !== null);
    return {
      membershipId: request.membershipId,
      userId: player.userId,
      name: player.firstName,
      initial: player.initial,
      photo: player.avatarUrl,
      sub: full ? t.noSpotLeft : format(t.requestSub, { position, level }),
      lines: full ? [] : lines,
      canAccept: !full,
    };
  });
}

export type OrganiserPlayerRow = {
  key: string;
  membershipId: string | null;
  userId: string | null;
  /** "You, organiser" for the organiser, the first name for the others. */
  name: string;
  /** The first name, for the toast and the question. */
  firstName: string;
  initial: string;
  photo: string | null;
  tone: "player" | "organiser";
  /** The position, or "Player" in a game without positions; then ", not confirmed yet" where it applies. */
  sub: string;
  /** Everyone but the organiser can be removed, except a player who left late and holds no spot. */
  canRemove: boolean;
  /** "player" opens their profile, "you" opens your Profile tab, "none" for a friend added by name. */
  opens: "player" | "you" | "none";
};

/**
 * "Players": everyone in the game, organiser first as the API sends them. `toConfirm` has the players a
 * repeating game carried over who have not confirmed this one yet (decision D8).
 */
export function organiserPlayerRows(
  game: GameDetail,
  ref: GameSheetReference,
  t: Texts,
  toConfirm: ReadonlySet<string> = new Set(),
): OrganiserPlayerRow[] {
  const sub = (player: PlayerSummary) => {
    const position = positionName(game, player.positionId, ref, t);
    // Who left after the late time stays listed for the organiser only (COURTAL-192).
    if (player.leftLate) return t.leftLate;
    return player.userId && toConfirm.has(player.userId) ? format(t.notConfirmed, { position }) : position;
  };
  return game.players.map((player, index) => ({
    key: player.membershipId ?? player.userId ?? `guest-${index}`,
    membershipId: player.membershipId ?? null,
    userId: player.userId,
    name: player.organiser ? t.youOrganiser : player.firstName,
    firstName: player.firstName,
    initial: player.initial,
    photo: player.avatarUrl,
    tone: player.organiser ? "organiser" : "player",
    sub: sub(player),
    canRemove: !player.organiser && !!player.membershipId && !player.leftLate,
    opens: player.organiser ? "you" : player.userId ? "player" : "none",
  }));
}

/** The player or requester a row stands for, for the profile sheet. */
export function personOf(game: GameDetail, userId: string): PlayerSummary | undefined {
  return (
    game.players.find((p) => p.userId === userId) ??
    game.requests?.find((r) => r.player.userId === userId)?.player
  );
}

/** What to say after accepting, declining or removing someone. */
export function doneText(action: MemberAction, name: string, t: Texts): string {
  return format(action === "accept" ? t.isIn : action === "decline" ? t.getsMessage : t.removed, { name });
}

/**
 * What to say when accepting, declining or removing fails with a problem type (api/openapi.yaml:
 * actOnMember). `null` when there is nothing to say: the person is already where the organiser wanted them
 * or gone, and the sheet loads the game again and shows how things are.
 */
export function memberProblem(type: string | undefined, name: string, t: Texts): string | null {
  switch (type?.split("/").pop()) {
    case "member-not-found":
    case "not-a-request":
    case "not-a-player":
    case "already-joined":
      return null;
    case "position-full":
    case "game-full":
      return format(t.noSpotFor, { name });
    case "game-cancelled":
      return t.gameCancelled;
    case "game-past":
      return t.gamePast;
    default:
      return t.memberFailed;
  }
}

/**
 * Whether the website can edit this game yet. An edit sends the players the organiser added, and the API
 * does not say which players with an account those are (the others joined by themselves and keep their
 * spots). Until it does, a game with such players cannot be edited without losing or doubling someone.
 */
export function canEditYet(players: readonly { organiser: boolean; guest: boolean }[]): boolean {
  return players.every((player) => player.organiser || player.guest);
}
