import type { SportId } from "@/components/cards/sport-images";
import { plural } from "@/features/games/card";
import { format, type Messages } from "@/i18n/messages";
import type { components } from "@/lib/api/schema";
import { bucharestDate, bucharestTime, shortDate } from "@/lib/dates";
import type { Language } from "@/lib/language";
import type { LevelId } from "@/lib/reference";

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
  levelId: LevelId | null;
  /** The level's name, or "Set your level" when the player has not set one. */
  level: string;
  /** How many of the bars are green: 1 for Beginner to 3 for Advanced, 0 without a level. */
  filled: number;
  note: string;
  label: string;
};

/**
 * The Level card's rows: every sport you play (from your profile) or have played (from your stats), in the
 * seed's order. The level is the one on your profile, which changes at once when you set it.
 */
export function levelRows(
  sports: readonly MySport[],
  stats: MyStats | null | undefined,
  ref: ProfileReference,
  t: Texts,
  language: Language,
): LevelRow[] {
  const mine = new Map(sports.map((sport) => [sport.sportId, sport.levelId]));
  const played = new Map((stats?.sports ?? []).map((sport) => [sport.sportId, sport]));
  return ref.sports
    .filter((sport) => mine.has(sport.id) || played.has(sport.id))
    .map((sport) => {
      const levelId = mine.has(sport.id)
        ? (mine.get(sport.id) ?? null)
        : (played.get(sport.id)?.levelId ?? null);
      const index = levelId ? ref.levels.findIndex((level) => level.id === levelId) : -1;
      const level = index === -1 ? t.setLevel : ref.levels[index].label;
      const note = gamesPlayedText(played.get(sport.id)?.gamesPlayed ?? 0, t, language);
      return {
        sportId: sport.id,
        sport: sport.label,
        levelId: index === -1 ? null : ref.levels[index].id,
        level,
        filled: index + 1,
        note,
        label: format(t.levelButton, { sport: sport.label, level, games: note }),
      };
    });
}

/** The level after the current one, as a tap on a Level row cycles them in the prototype. None comes first. */
export function nextLevel(current: LevelId | null, ref: ProfileReference): LevelId {
  const index = current ? ref.levels.findIndex((level) => level.id === current) : -1;
  return ref.levels[(index + 1) % ref.levels.length].id;
}

/**
 * Your sports with one changed or added, ready for PUT /me/sports. A sport you have played but not added
 * to your profile is added with the level, as setting a level is how you say you play it.
 */
export function withLevel(sports: readonly MySport[], sportId: string, levelId: LevelId | null): MySport[] {
  if (sports.some((sport) => sport.sportId === sportId)) {
    return sports.map((sport) => (sport.sportId === sportId ? { ...sport, levelId } : sport));
  }
  return [...sports, { sportId, levelId, preferredPositionId: null }];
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

/** A game you asked to join or are in: "Waiting for Mara" with Cancel, or "Confirmed" with Leave. */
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
    status: waiting ? format(t.waitingFor, { name: game.organiserFirstName }) : t.confirmed,
    statusTone: waiting ? "grey" : "green",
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
  sport: SportId;
  title: string;
  date: string;
  venue: string;
  meta: string;
};

const SPORT_IDS: readonly string[] = ["tennis", "football", "padel", "volleyball", "basketball"];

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
    sport: (SPORT_IDS.includes(game.sportId) ? game.sportId : "football") as SportId,
    title: game.title,
    date: shortDate(bucharestDate(game.startsAt), language),
    venue: game.venue.name,
    meta,
  };
}
