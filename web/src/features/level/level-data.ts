"use client";

import { useEffect, useSyncExternalStore } from "react";

import { browserApi, csrfHeaders } from "@/lib/api/browser";
import { currentMe, setMe } from "@/lib/me";

import type { LevelChoice, LevelSurvey, PlayerLevel } from "./level";

/*
 * Your levels from the surveys, loaded once per account and shared by Profile and the level sheet, so a
 * level you just got or moved shows in both at once. `null` when they could not be loaded.
 */
let mine: { userId: string; levels: PlayerLevel[] | null } | undefined;
/** The account whose levels are on their way. */
let loading: string | undefined;
/** Levels set here while the list was on its way: they are newer than what the list brings. */
let setMeanwhile: PlayerLevel[] = [];
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function withLevel(levels: readonly PlayerLevel[], level: PlayerLevel): PlayerLevel[] {
  return levels.some((one) => one.sportId === level.sportId)
    ? levels.map((one) => (one.sportId === level.sportId ? level : one))
    : [...levels, level];
}

async function load(userId: string) {
  loading = userId;
  setMeanwhile = [];
  let levels: PlayerLevel[] | null = null;
  try {
    const { data } = await browserApi().GET("/api/v1/me/levels");
    levels = data ?? null;
  } catch {
    levels = null;
  }
  if (loading !== userId) return;
  loading = undefined;
  if (levels) levels = setMeanwhile.reduce(withLevel, levels);
  else if (setMeanwhile.length) levels = setMeanwhile;
  mine = { userId, levels };
  emit();
}

/**
 * Your levels from the surveys: undefined while they load, null when they could not be loaded. Loads
 * nothing without an account.
 */
export function useMyLevels(userId: string | undefined): PlayerLevel[] | null | undefined {
  const levels = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => (userId && mine?.userId === userId ? mine.levels : undefined),
    () => undefined,
  );
  useEffect(() => {
    if (userId && mine?.userId !== userId && loading !== userId) void load(userId);
  }, [userId]);
  return levels;
}

/** Loads your levels again, after they could not be loaded. */
export function reloadMyLevels() {
  const userId = currentMe()?.id;
  if (userId && loading !== userId) void load(userId);
}

/** Keeps a level the API just gave: in the shared list, and as the sport's level on your profile. */
export function setMyLevel(level: PlayerLevel) {
  const me = currentMe();
  if (!me) return;
  if (loading === me.id) setMeanwhile = withLevel(setMeanwhile, level);
  if (mine?.userId === me.id) mine = { userId: me.id, levels: withLevel(mine.levels ?? [], level) };
  // The survey adds the sport to your sports when it was not there.
  const sports = me.sports.some((sport) => sport.sportId === level.sportId)
    ? me.sports.map((sport) => (sport.sportId === level.sportId ? { ...sport, level: level.level } : sport))
    : [
        ...me.sports,
        { sportId: level.sportId, levelId: null, level: level.level, preferredPositionId: null },
      ];
  setMe({ ...me, sports });
  emit();
}

/**
 * Takes over the positions your profile has now: a survey answer may have set one ("I play in goal"), which
 * only the backend knows (COURTAL-180). The levels stay as they are here. Does nothing when it fails.
 */
export async function refreshPositions(): Promise<void> {
  try {
    const { data } = await browserApi().GET("/api/v1/me");
    const me = currentMe();
    if (!data || me?.id !== data.id) return;
    const positions = new Map(data.sports.map((sport) => [sport.sportId, sport.preferredPositionId]));
    setMe({
      ...me,
      sports: me.sports.map((sport) => ({
        ...sport,
        preferredPositionId: positions.get(sport.sportId) ?? null,
      })),
    });
  } catch {
    // Profile shows the position from before until the page loads again; nothing is lost.
  }
}

/** A sport's survey, in your language. Null when it could not be loaded. */
export async function loadSurvey(sportId: string): Promise<LevelSurvey | null> {
  try {
    const { data } = await browserApi().GET("/api/v1/level-surveys/{sportId}", {
      params: { path: { sportId } },
    });
    return data ?? null;
  } catch {
    return null;
  }
}

/**
 * Sends your answers for a version of the survey and gets your level. "changed" when the survey changed since
 * it was loaded (409 `survey-changed`), so the questions must be loaded again. Null when that did not work.
 */
export async function sendSurvey(
  sportId: string,
  version: number,
  answers: LevelChoice[],
): Promise<PlayerLevel | "changed" | null> {
  try {
    const api = browserApi();
    const { data, response } = await api.POST("/api/v1/me/levels/{sportId}/survey", {
      params: { path: { sportId } },
      body: { version, answers },
      headers: await csrfHeaders(api),
    });
    if (response.status === 409) return "changed";
    return data ?? null;
  } catch {
    return null;
  }
}

/** Moves your level from the survey by an adjustment, -0.5 to 0.5. Null when that did not work. */
export async function moveLevel(sportId: string, adjustment: number): Promise<PlayerLevel | null> {
  try {
    const api = browserApi();
    const { data } = await api.PATCH("/api/v1/me/levels/{sportId}", {
      params: { path: { sportId } },
      body: { adjustment },
      headers: await csrfHeaders(api),
    });
    return data ?? null;
  } catch {
    return null;
  }
}
