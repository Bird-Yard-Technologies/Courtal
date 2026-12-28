import { plural } from "@/features/games/card";
import { fromOlderSurvey, LEVEL_BARS, levelBars, levelText, type PlayerLevel } from "@/features/level/level";
import { format, type Messages } from "@/i18n/messages";
import type { components } from "@/lib/api/schema";
import { bucharestDate, bucharestTime, dateInText, shortDate } from "@/lib/dates";
import type { Language } from "@/lib/language";

import type { ProfileReference } from "./reference-types";

export type MyStats = components["schemas"]["MyStats"];
export type Badge = components["schemas"]["Badge"];
export type HistoryGame = components["schemas"]["HistoryGame"];
export type MyGame = components["schemas"]["MyGame"];
export type MySport = components["schemas"]["MySport"];

type Texts = Messages["profile"];

const LANGUAGE_LOCALE: Record<Language, string> = { en: "en-GB", ro: "ro-RO" };

/** "1 game played", "3 games played", "No games yet". */
export function gamesPlayedText(n: number, t: Texts, language: Language): string {
  if (n === 0) return t.noGamesYet;
  return plural(n, { one: t.gamesPlayedOne, other: t.gamesPlayedOther, many: t.gamesPlayedMany }, language);
}

/** A row of the Level card: the sport, its level (or none yet) and the games played in it. */
export type LevelRow = {
  sportId: string;
  sport: string;
  /**
   * The level from the sport's survey with its band's name, "3.4 Intermediate" (decision D24). Without a
   * survey: "Unleveled", whatever was set before the surveys (decision D7).
   */
  level: string;
  /** How many bars the row has: one per whole level of the 0 to 7 scale. */
  bars: number;
  /** How many of the bars are green; 0 without a level. */
  filled: number;
  /** Whether the level comes from the sport's survey; without one the row offers to set it. */
  surveyed: boolean;
  note: string;
};

/**
 * The Level card's rows: every sport you play (from your profile) or have played (from your stats), in the
 * seed's order. A sport whose survey you took shows that level, with the band's name once your levels have
 * loaded. The others show as unleveled: a level set before the surveys is not a 0 to 7 level (D24). A level
 * from an older survey than the sport's survey now offers the new one in place of the games played (COURTAL-181).
 */
export function levelRows(
  sports: readonly MySport[],
  stats: MyStats | null | undefined,
  levels: readonly PlayerLevel[] | null | undefined,
  ref: ProfileReference,
  t: Texts,
  language: Language,
): LevelRow[] {
  const mine = new Map(sports.map((sport) => [sport.sportId, sport]));
  const played = new Map((stats?.sports ?? []).map((sport) => [sport.sportId, sport]));
  const bands = new Map((levels ?? []).map((level) => [level.sportId, level.band.name]));
  const older = new Set((levels ?? []).filter(fromOlderSurvey).map((level) => level.sportId));
  return ref.sports
    .filter((sport) => mine.has(sport.id) || played.has(sport.id))
    .map((sport) => {
      const note = gamesPlayedText(played.get(sport.id)?.gamesPlayed ?? 0, t, language);
      const surveyed = mine.get(sport.id)?.level;
      if (surveyed != null) {
        const band = bands.get(sport.id);
        return {
          sportId: sport.id,
          sport: sport.label,
          level: band ? `${levelText(surveyed, language)} ${band}` : levelText(surveyed, language),
          bars: LEVEL_BARS,
          filled: levelBars(surveyed),
          surveyed: true,
          note: older.has(sport.id) ? t.newSurvey : note,
        };
      }
      return {
        sportId: sport.id,
        sport: sport.label,
        level: t.unleveled,
        bars: LEVEL_BARS,
        filled: 0,
        surveyed: false,
        note,
      };
    });
}

/** A row of the Preferred position card: the sport and the position you like to play, or "No preference". */
export type PositionRow = { sportId: string; sport: string; position: string };

/**
 * The Preferred position card's rows (COURTAL-195): the Level card's sports that have positions, in the
 * seed's order. Organisers see the position on your requests, and the game sheet picks it for you.
 */
export function positionRows(
  sports: readonly MySport[],
  stats: MyStats | null | undefined,
  ref: ProfileReference,
  t: Texts,
): PositionRow[] {
  const mine = new Map(sports.map((sport) => [sport.sportId, sport.preferredPositionId]));
  const played = new Set((stats?.sports ?? []).map((sport) => sport.sportId));
  return ref.sports
    .filter((sport) => ref.positions[sport.id] && (mine.has(sport.id) || played.has(sport.id)))
    .map((sport) => ({
      sportId: sport.id,
      sport: sport.label,
      position:
        ref.positions[sport.id].find((position) => position.id === mine.get(sport.id))?.label ??
        t.noPreference,
    }));
}

/** Your sports with one more, as they are when it is already there: its level and position stay. */
export function withSport(sports: readonly MySport[], sportId: string): MySport[] {
  return sports.some((sport) => sport.sportId === sportId)
    ? [...sports]
    : [...sports, { sportId, levelId: null, preferredPositionId: null }];
}

/** Your sports with the position you prefer in one of them; `null` for no preference. */
export function withPosition(
  sports: readonly MySport[],
  sportId: string,
  preferredPositionId: string | null,
): MySport[] {
  return withSport(sports, sportId).map((sport) =>
    sport.sportId === sportId ? { ...sport, preferredPositionId } : sport,
  );
}

/** The sports you can still add: those in the seed not yet on your profile or in your stats, in order. */
export function sportsToAdd(
  sports: readonly MySport[],
  stats: MyStats | null | undefined,
  ref: ProfileReference,
): { id: string; label: string }[] {
  const taken = new Set([...sports.map((s) => s.sportId), ...(stats?.sports ?? []).map((s) => s.sportId)]);
  return ref.sports.filter((sport) => !taken.has(sport.id));
}

/** The short month of a "YYYY-MM-DD" date: "Nov", "nov". */
function shortMonth(date: string, language: Language): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(LANGUAGE_LOCALE[language], { month: "short", timeZone: "UTC" })
    .format(new Date(Date.UTC(year, month - 1, day, 12)))
    .replace(".", "");
}

/** A day and short month in Cluj's time: "14 Nov", "14 nov". */
export function dayMonth(timestamp: string, language: Language): string {
  const date = bucharestDate(timestamp);
  return `${Number(date.slice(8, 10))} ${shortMonth(date, language)}`;
}

/** What a badge shows: its date once earned, or "4 of 5" with a bar while in progress. */
export type BadgeView = {
  id: string;
  title: string;
  iconPath: string;
  earned: boolean;
  /** "14 Nov", or "4 of 5". */
  caption: string;
  /** From 0 to 100, for the bar of a badge in progress. */
  percent: number;
  label: string;
};

export function badgeView(badge: Badge, t: Texts, language: Language): BadgeView {
  const earned = !!badge.earnedAt;
  const have = Math.min(badge.progress, badge.target);
  const caption = badge.earnedAt
    ? dayMonth(badge.earnedAt, language)
    : format(t.badgeProgress, { have, target: badge.target });
  return {
    id: badge.id,
    title: badge.title,
    iconPath: badge.iconPath,
    earned,
    caption,
    percent: badge.target > 0 ? Math.round((have / badge.target) * 100) : 0,
    label: badge.earnedAt
      ? format(t.badgeEarnedLabel, { title: badge.title, date: caption })
      : format(t.badgeProgressLabel, { title: badge.title, have, target: badge.target }),
  };
}

/** "4 of 6 earned". */
export function badgesEarned(badges: readonly Badge[], t: Texts): string {
  return format(t.badgesEarned, { n: badges.filter((b) => b.earnedAt).length, total: badges.length });
}

/** A row of Your games, as in the prototype. */
export type GameRow = {
  id: string;
  /** The date tile: short month in capitals and the day, "DEC" over "12". Empty for a game with no day. */
  month: string;
  day: string;
  organised: boolean;
  title: string;
  sub: string;
  status: string;
  /** Green for Confirmed and for your own games, grey while you wait. */
  statusTone: "green" | "grey";
  action: "cancel" | "leave" | "manage";
  actionText: string;
  actionLabel: string;
  organiserFirstName: string;
};

function tile(date: string | undefined, language: Language): { month: string; day: string } {
  if (!date) return { month: "", day: "" };
  return {
    month: shortMonth(date, language).toLocaleUpperCase(LANGUAGE_LOCALE[language]),
    day: String(Number(date.slice(8, 10))),
  };
}

/**
 * A game you asked to join or are in: "Waiting for Mara" with Cancel, or "Confirmed" with Leave. A spot a
 * repeating game kept for you says "Not confirmed yet" until you confirm it on the game sheet (D8).
 */
/** Where you stand in a game of your group (COURTAL-162), or null for any other game. */
function groupStatus(game: MyGame, t: Texts, language: Language): string | null {
  if (game.myStatus === null && game.signUpClosesAt) {
    const closes = game.signUpClosesAt;
    return format(t.signUpBy, {
      when: `${dateInText(bucharestDate(closes), language)}, ${bucharestTime(closes)}`,
    });
  }
  if (game.myStatus === "signed_up") return t.waitingList;
  if (game.myStatus === "reserve") return format(t.reserve, { n: game.myReservePlace ?? 1 });
  if (game.myStatus === "declined_week") return t.notThisWeek;
  return null;
}

export function joinedRow(game: MyGame, t: Texts, language: Language): GameRow {
  const date = game.startsAt ? bucharestDate(game.startsAt) : undefined;
  const title = game.startsAt
    ? format(t.gameTitle, { title: game.title, time: bucharestTime(game.startsAt) })
    : game.title;
  const waiting = game.myStatus === "requested";
  return {
    id: game.id,
    ...tile(date, language),
    organised: false,
    title,
    sub: game.venue.name || t.noCourt,
    status: waiting
      ? format(t.waitingFor, { name: game.organiserFirstName })
      : game.myStatus === "to_confirm"
        ? t.toConfirm
        : (groupStatus(game, t, language) ?? t.confirmed),
    statusTone: game.myStatus === "accepted" ? "green" : "grey",
    action: waiting ? "cancel" : "leave",
    actionText: waiting ? t.cancel : t.leave,
    actionLabel: format(waiting ? t.cancelLabel : t.leaveLabel, { title }),
    organiserFirstName: game.organiserFirstName,
  };
}

/**
 * A game you organise: "2 requests waiting" or "Open", with Manage. A game with "Find one later" has no time
 * or court yet; its tile shows the first day it could be on from today, as on the Games tab.
 */
export function organisedRow(
  game: MyGame,
  candidateDays: readonly string[] | undefined,
  today: string,
  t: Texts,
  language: Language,
): GameRow {
  let date: string | undefined;
  let title = game.title;
  let venue = game.venue.name;
  if (game.startsAt) {
    date = bucharestDate(game.startsAt);
    title = format(t.gameTitle, { title: game.title, time: bucharestTime(game.startsAt) });
  } else {
    const days = [...(candidateDays ?? [])].sort();
    date = days.find((day) => day >= today) ?? days[0];
    venue = "";
  }
  return {
    id: game.id,
    ...tile(date, language),
    organised: true,
    title,
    sub: format(t.organisedSub, { venue: venue || t.noCourt, filled: game.filled, total: game.total }),
    status: game.waitingRequests
      ? plural(
          game.waitingRequests,
          { one: t.requestsOne, other: t.requestsOther, many: t.requestsMany },
          language,
        )
      : t.open,
    statusTone: "green",
    action: "manage",
    actionText: t.manage,
    actionLabel: format(t.manageLabel, { title }),
    organiserFirstName: game.organiserFirstName,
  };
}

/** A row of History. */
export type HistoryRow = {
  id: string;
  /** The sport's id, for its picture. */
  sport: string;
  title: string;
  date: string;
  venue: string;
  meta: string;
};

/**
 * A past game. Under Played: "4 players, 2 new to you", or "Organised by you, 3 new to you". Under
 * Organised: "Full, 12 of 12 players", or "9 of 12 players".
 */
export function historyRow(
  game: HistoryGame,
  tab: "played" | "organised",
  t: Texts,
  language: Language,
): HistoryRow {
  const newToYou = game.newToYou
    ? plural(game.newToYou, { one: t.newOne, other: t.newOther, many: t.newMany }, language)
    : "";
  let meta: string;
  if (tab === "organised") {
    meta = format(game.players >= game.total ? t.full : t.notFull, {
      players: game.players,
      total: game.total,
    });
  } else {
    const first = game.organisedByMe
      ? t.organisedByYou
      : plural(game.players, { one: t.playersOne, other: t.playersOther, many: t.playersMany }, language);
    meta = newToYou ? `${first}, ${newToYou}` : first;
  }
  return {
    id: game.gameId,
    sport: game.sportId,
    title: game.title,
    date: shortDate(bucharestDate(game.startsAt), language),
    venue: game.venue.name,
    meta,
  };
}
