import { readFileSync } from "node:fs";
import path from "node:path";

import type { Page, Route } from "@playwright/test";

/*
 * The level surveys' test data (COURTAL-128): the team's own questions, answers, scoring and bands from
 * docs/level-survey.json, so the tests show what a player sees. The answers here play the backend: they
 * score a survey as docs/level-survey.md says and keep the levels.
 */

type Language = "en" | "ro";
type Answer = { id: string; en: string; ro: string; value: number; cap?: number };
type Question = { id: string; weight: number; en: string; ro: string; answers: Answer[] };
type Band = { from: number; en: string; ro: string; descriptionEn: string; descriptionRo: string };

const content = JSON.parse(
  readFileSync(path.join(__dirname, "..", "..", "docs", "level-survey.json"), "utf8"),
) as { bands: Band[]; sports: Record<string, Question[]> };

export type Level = {
  sportId: string;
  level: number;
  surveyLevel: number;
  adjustment: number;
  band: { from: number; name: string; description: string };
  surveyedAt: string;
};

type Sport = {
  sportId: string;
  levelId: string | null;
  level?: number | null;
  preferredPositionId: string | null;
};

/** What the level routes read and change; the Profile's test server is one. */
export type LevelServer = {
  me: { sports: Sport[] };
  levels: Level[];
  failWrites: boolean;
  /** Answers GET /level-surveys with an error while true. */
  failSurvey: boolean;
};

const round = (level: number) => Math.round(level * 10) / 10;

/** A sport's survey as the API gives it: the texts in one language, without the scoring. */
export function survey(sportId: string, language: Language = "en") {
  return {
    sportId,
    questions: content.sports[sportId].map((question) => ({
      id: question.id,
      text: question[language],
      answers: question.answers.map((answer) => ({ id: answer.id, text: answer[language] })),
    })),
  };
}

/** The level a set of answers gives: the weighted average, under the lowest cap, rounded to 0.1. */
export function score(sportId: string, answers: { questionId: string; answerId: string }[]): number {
  let sum = 0;
  let weights = 0;
  let cap = 7;
  for (const question of content.sports[sportId]) {
    const chosen = answers.find((answer) => answer.questionId === question.id)?.answerId;
    const answer = question.answers.find((one) => one.id === chosen)!;
    sum += question.weight * answer.value;
    weights += question.weight;
    cap = Math.min(cap, answer.cap ?? 7);
  }
  return round(Math.max(0, Math.min(cap, sum / weights)));
}

/** The band a level is in, in one language. */
export function band(level: number, language: Language = "en"): Level["band"] {
  const found = [...content.bands].reverse().find((one) => level >= one.from)!;
  return {
    from: found.from,
    name: found[language],
    description: language === "ro" ? found.descriptionRo : found.descriptionEn,
  };
}

/** A level as the API gives it. */
export function levelOf(
  sportId: string,
  surveyLevel: number,
  adjustment = 0,
  language: Language = "en",
): Level {
  const level = round(Math.max(0, Math.min(7, surveyLevel + adjustment)));
  return {
    sportId,
    level,
    surveyLevel,
    adjustment,
    band: band(level, language),
    surveyedAt: "2026-12-10T12:00:00Z",
  };
}

/** Answers the level requests from the data above. `record` notes each change, as the Profile's routes do. */
export async function setUpLevels(
  page: Page,
  server: LevelServer,
  record: (route: Route) => void,
  language: Language = "en",
) {
  const problem = { status: 500, contentType: "application/problem+json", json: { status: 500 } };
  const sportOf = (route: Route) => new URL(route.request().url()).pathname.split("/")[5];
  const keep = (level: Level) => {
    server.levels = [...server.levels.filter((one) => one.sportId !== level.sportId), level];
    const sports = server.me.sports;
    server.me.sports = sports.some((sport) => sport.sportId === level.sportId)
      ? sports.map((sport) => (sport.sportId === level.sportId ? { ...sport, level: level.level } : sport))
      : [...sports, { sportId: level.sportId, levelId: null, level: level.level, preferredPositionId: null }];
    return level;
  };

  await page.route("**/api/v1/me/levels", (route) => route.fulfill({ json: server.levels }));
  await page.route("**/api/v1/level-surveys/*", (route) => {
    if (server.failSurvey) return route.fulfill(problem);
    const sportId = new URL(route.request().url()).pathname.split("/").pop()!;
    return route.fulfill({ json: survey(sportId, language) });
  });
  await page.route("**/api/v1/me/levels/*/survey", (route) => {
    record(route);
    if (server.failWrites) return route.fulfill(problem);
    const sportId = sportOf(route);
    const level = score(sportId, route.request().postDataJSON().answers);
    return route.fulfill({ json: keep(levelOf(sportId, level, 0, language)) });
  });
  await page.route("**/api/v1/me/levels/*", (route) => {
    record(route);
    if (server.failWrites) return route.fulfill(problem);
    const sportId = sportOf(route);
    const before = server.levels.find((one) => one.sportId === sportId);
    if (!before) {
      return route.fulfill({ status: 409, contentType: "application/problem+json", json: { status: 409 } });
    }
    const { adjustment } = route.request().postDataJSON() as { adjustment: number };
    return route.fulfill({ json: keep(levelOf(sportId, before.surveyLevel, adjustment, language)) });
  });
}
