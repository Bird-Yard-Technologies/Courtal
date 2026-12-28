import { format, type Messages } from "@/i18n/messages";
import type { components } from "@/lib/api/schema";
import { bucharestDate, bucharestTime, bucharestToday, longDate, weekdayIndex } from "@/lib/dates";
import type { Language } from "@/lib/language";
import type { InviteReference, TimeWindowId } from "@/lib/reference";
import { plural } from "@/features/games/card";
import { daysJoin, listJoin } from "@/features/share/summary";

export type Invite = components["schemas"]["PublicInvite"];
export type JoinBody = components["schemas"]["JoinInviteRequest"];

type Texts = Messages["invite"];
type ShareTexts = Messages["share"];

/** The code at the end of an invite link, as the API takes it: 4 to 8 letters and digits. */
const CODE = /^[A-Za-z2-9]{4,8}$/;

export function validCode(code: string): boolean {
  return CODE.test(code);
}

/** What the visitor chose: a position, and for "Find one later" games the times they can play. */
export type Pick = {
  positionId: string | null;
  /** Chosen tiles, each "2026-12-12.evening". */
  times: string[];
};

export const NO_PICK: Pick = { positionId: null, times: [] };

/**
 * What the page shows instead of the choices:
 * - `open`: the visitor can pick and join;
 * - `cancelled`, `past`, `started`, `full`: one sentence, and no button to join.
 */
export type InviteState = "open" | "cancelled" | "past" | "started" | "full";

/** Whether the game has started, or for "Find one later" games every day has gone by. As the API decides it. */
export function isPast(invite: Invite, now: Date): boolean {
  if (invite.status === "finished") return true;
  if (invite.court === "have")
    return !!invite.startsAt && new Date(invite.startsAt).getTime() <= now.getTime();
  const today = bucharestToday(now);
  return invite.candidateDays.length > 0 && invite.candidateDays.every((day) => day < today);
}

/**
 * The state of the page. `now` is left out on the server, which only knows the game's own status: the
 * browser checks the clock once the page is running, so a cached page never calls a game over too early.
 */
export function inviteState(invite: Invite, now?: Date): InviteState {
  if (invite.status === "cancelled") return "cancelled";
  if (invite.status === "finished") return "past";
  // On its day the game is not over at its first minute: its players still look for it (COURTAL-419).
  if (now && isPast(invite, now)) return invite.court === "have" ? "started" : "past";
  if (invite.openPositions.every((position) => position.open <= 0)) return "full";
  return "open";
}

/**
 * The green line of the card: "Saturday 5 Dec, 19:00-20:30", or "Sat and Sun, evening or morning" for
 * "Find one later" games. Always the date itself, never "Today": the link is opened days after it is sent.
 */
export function whenLine(invite: Invite, ref: InviteReference, t: ShareTexts, language: Language): string {
  if (invite.court === "find_later" || !invite.startsAt) {
    const days = [...invite.candidateDays].sort().map((date) => ref.weekdays[weekdayIndex(date)]);
    const windows = invite.timeWindowIds.map((id) => ref.timeWindows[id].label.toLocaleLowerCase(language));
    return [daysJoin(days, t.and, language), listJoin(windows, t.or)].filter(Boolean).join(", ");
  }
  const start = bucharestTime(invite.startsAt);
  const end = bucharestTime(
    new Date(new Date(invite.startsAt).getTime() + invite.lengthMinutes * 60_000).toISOString(),
  );
  return `${longDate(bucharestDate(invite.startsAt), language)}, ${start}-${end}`;
}

/** "Făget Sport Arena, Intermediate", or "No court yet, Intermediate". */
export function venueLine(invite: Invite, ref: InviteReference, t: ShareTexts): string {
  const place = invite.court === "find_later" || !invite.venueName ? t.noCourt : invite.venueName;
  return `${place}, ${ref.levels[invite.levelId]}`;
}

export type SpotRow = { positionId: string; label: string; detail: string; full: boolean };

/** "3 spots left", over every position; null when the game is full. */
export function spotsLeft(invite: Invite, t: Texts, language: Language): string | null {
  const open = invite.openPositions.reduce((sum, row) => sum + Math.max(0, row.open), 0);
  return open ? plural(open, { one: t.spotsOne, other: t.spotsOther, many: t.spotsMany }, language) : null;
}

/**
 * The rows of "Pick your spot": every position of the game with "{n} open", or "Full". Empty when there is
 * nothing to choose: positions are off, or the game has one kind of spot.
 */
export function spotRows(invite: Invite, ref: InviteReference, t: Texts, language: Language): SpotRow[] {
  if (!invite.positionsEnabled || invite.openPositions.length < 2) return [];
  return invite.openPositions.flatMap(({ positionId, open }) =>
    positionId === null
      ? []
      : [
          {
            positionId,
            label: ref.positions[positionId]?.label ?? positionId,
            detail:
              open > 0
                ? plural(open, { one: t.openOne, other: t.openOther, many: t.openMany }, language)
                : t.full,
            full: open <= 0,
          },
        ],
  );
}

export type TimeTile = { id: string; title: string; detail: string };

/**
 * The tiles of "When can you play?": one per day and time of day the organiser offered, as in the
 * prototype: "Sat 12" with "Evening, 19-23".
 */
export function timeTiles(invite: Invite, ref: InviteReference): TimeTile[] {
  if (invite.court !== "find_later") return [];
  return [...invite.candidateDays].sort().flatMap((date) =>
    invite.timeWindowIds.map((windowId) => ({
      id: `${date}.${windowId}`,
      title: `${ref.weekdays[weekdayIndex(date)]} ${Number(date.slice(8, 10))}`,
      detail: `${ref.timeWindows[windowId].label}, ${ref.timeWindows[windowId].hours}`,
    })),
  );
}

/** The position that is sent: the chosen one, or the game's only kind of spot. */
function positionOf(invite: Invite, pick: Pick): string | null | undefined {
  if (!invite.positionsEnabled) return null;
  if (invite.openPositions.length < 2) return invite.openPositions[0]?.positionId ?? null;
  const chosen = invite.openPositions.find((p) => p.positionId === pick.positionId);
  return chosen && chosen.open > 0 ? chosen.positionId : undefined;
}

/** The chosen tiles that the game still offers. */
function timesOf(invite: Invite, pick: Pick): string[] {
  const offered = new Set(
    invite.candidateDays.flatMap((date) => invite.timeWindowIds.map((windowId) => `${date}.${windowId}`)),
  );
  return pick.times.filter((id) => offered.has(id));
}

/** The visitor's choice, without anything the game does not offer, such as a position that filled up. */
export function cleanPick(invite: Invite, pick: Pick): Pick {
  const position = invite.openPositions.find(
    (p) => p.positionId !== null && p.positionId === pick.positionId,
  );
  return {
    // A full one can be waited for (COURTAL-424).
    positionId: position && (position.open > 0 || invite.waitingList) ? position.positionId : null,
    times: invite.court === "find_later" ? timesOf(invite, pick) : [],
  };
}

/**
 * The position to wait for (COURTAL-424): the full one that was picked, or `null` when a full game has nothing to
 * pick. `undefined` when there is nothing to wait for, or in a full game a position is still to be picked.
 */
export function waitPosition(invite: Invite, pick: Pick): string | null | undefined {
  if (!invite.waitingList) return undefined;
  const full = invite.openPositions.every((position) => position.open <= 0);
  if (!invite.positionsEnabled) return full ? null : undefined;
  if (invite.openPositions.length < 2) return full ? invite.openPositions[0]?.positionId : undefined;
  const chosen = invite.openPositions.find((p) => p.positionId === pick.positionId);
  return chosen && chosen.open <= 0 ? chosen.positionId : undefined;
}

/**
 * What Join sends, or `null` while something is still to be picked: the chosen tiles, each a day with its time of
 * day (COURTAL-394).
 */
export function joinBody(invite: Invite, pick: Pick): JoinBody | null {
  const positionId = positionOf(invite, pick);
  if (positionId === undefined) return null;
  if (invite.court !== "find_later") return { positionId };
  const times = timesOf(invite, pick);
  if (times.length === 0) return null;
  return {
    positionId,
    availableTimes: [...times].sort().map((id) => {
      const [day, windowId] = id.split(".");
      return { day, timeWindowId: windowId as TimeWindowId };
    }),
  };
}

/** The choice in the page's address, so it is still there after signing up: `?spot=def&times=...`. */
export const SPOT_PARAM = "spot";
export const TIMES_PARAM = "times";

/** The address of the invite page with the visitor's choice in it. */
export function inviteAddress(pathname: string, pick: Pick): string {
  const params = new URLSearchParams();
  if (pick.positionId) params.set(SPOT_PARAM, pick.positionId);
  if (pick.times.length) params.set(TIMES_PARAM, pick.times.join(","));
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

/** The choice from the page's address. What the game does not offer is dropped by `cleanPick`. */
export function pickFrom(params: { spot?: string | string[]; times?: string | string[] }): Pick {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const spot = first(params.spot);
  const times = first(params.times);
  return {
    positionId: spot && /^[a-z_]{1,24}$/.test(spot) ? spot : null,
    times: times
      ? times
          .split(",")
          .filter((id) => /^\d{4}-\d{2}-\d{2}\.[a-z]{1,16}$/.test(id))
          .slice(0, 40)
      : [],
  };
}

/** The Google Maps search for the venue, as the prototype's venue sheet links it. */
export function mapsUrl(venueName: string, city: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${venueName}, ${city}`)}`;
}

/** The calendar file of the game, for Add to calendar. */
export function calendarUrl(code: string): string {
  return `/api/v1/public/invites/${encodeURIComponent(code)}/calendar.ics`;
}

/** The button's text: "Join game", or "Ask to join" when the organiser accepts each person. */
export function joinLabel(invite: Invite, t: Texts): string {
  return invite.linkJoin === "approval" ? t.ask : t.join;
}

/** The line under "You're in." or "You asked to join.". */
export function joinedLine(
  invite: Invite,
  status: "accepted" | "requested",
  ref: InviteReference,
  texts: { invite: Texts; share: ShareTexts },
  language: Language,
): string {
  if (status === "requested") {
    const full = spotsLeft(invite, texts.invite, language) === null;
    return format(full ? texts.invite.waitingFull : texts.invite.waiting, {
      name: invite.organiserFirstName,
    });
  }
  if (invite.court === "find_later" || !invite.startsAt) {
    return format(texts.invite.willConfirmTime, { name: invite.organiserFirstName });
  }
  return whenLine(invite, ref, texts.share, language);
}
