import { readFileSync } from "node:fs";
import path from "node:path";

import type { Page, Route } from "@playwright/test";

/*
 * The level surveys' test data (COURTAL-128): the team's own questions, answers, scoring and bands from a
 * copy of docs/level-survey.json as COURTAL-125 wrote it (version 1, level-survey-v1.json), so the tests
 * show what a player saw and do not change when a sport's questions are rewritten (COURTAL-182 to 186).
 * A test can give a sport a survey in the new shape (COURTAL-181, NEW_SHAPE_FOOTBALL). The answers here
 * play the backend: they score a survey as docs/level-survey.md says and keep the levels.
 */

type Language = "en" | "ro";
type Answer = {
  id: string;
  en: string;
  ro: string;
  value?: number;
  cap?: number;
  floor?: number;
  limit?: { questions: string[]; max: number };
  positionId?: string;
  descriptionEn?: string;
  descriptionRo?: string;
};
type Question = {
  id: string;
  weight?: number;
  scored?: boolean;
  en: string;
  ro: string;
  noteEn?: string;
  noteRo?: string;
  showIf?: { question: string; answers: string[] };
  answers: Answer[];
};
type Band = { from: number; en: string; ro: string; descriptionEn: string; descriptionRo: string };
export type SurveyContent = { version: number; questions: Question[] };

const content = JSON.parse(readFileSync(path.join(__dirname, "level-survey-v1.json"), "utf8")) as {
  bands: Band[];
  sports: Record<string, Question[]>;
};

const a = (id: string, en: string, ro: string, more: Partial<Answer> = {}): Answer => ({
  id,
  en,
  ro,
  ...more,
});

/**
 * Football in the new shape, for the tests of follow-ups and context questions: where you play (context,
 * not scored), a keeper question for keepers in place of the ball question, and how long you have played.
 */
export const NEW_SHAPE_FOOTBALL: SurveyContent = {
  version: 2,
  questions: [
    {
      id: "position",
      scored: false,
      en: "Where do you usually play?",
      ro: "Unde joci de obicei?",
      answers: [
        a("gk", "In goal", "În poartă", { positionId: "gk" }),
        a("def", "At the back", "În apărare", { positionId: "def" }),
        a("any", "Anywhere", "Oriunde"),
      ],
    },
    {
      id: "keeper",
      weight: 2,
      en: "In goal...",
      ro: "În poartă...",
      showIf: { question: "position", answers: ["gk"] },
      answers: [
        a("1", "I go in goal only when it is my turn", "Intru în poartă doar când îmi vine rândul", {
          value: 1,
        }),
        a("2", "I have played in goal for a club", "Am jucat în poartă la un club", { value: 4.5 }),
      ],
    },
    {
      id: "ball",
      weight: 2,
      en: "When the ball comes to you...",
      ro: "Când mingea vine la tine...",
      noteEn: "Think of a normal game against players at your level.",
      noteRo: "Gândește-te la un meci obișnuit cu jucători de nivelul tău.",
      showIf: { question: "position", answers: ["def", "any"] },
      answers: [
        a("1", "It often bounces off me", "Des îmi sare de pe picior", { value: 1 }),
        a("2", "I control it with one touch", "O controlez dintr-o atingere", {
          value: 3.5,
          descriptionEn: "And pass to a teammate most of the time.",
          descriptionRo: "Și de cele mai multe ori o pasez unui coleg.",
        }),
      ],
    },
    {
      id: "years",
      weight: 1,
      en: "How long have you played football, in total?",
      ro: "De cât timp joci fotbal, în total?",
      answers: [
        a("under1", "Less than a year", "Mai puțin de un an", { value: 1.2, cap: 3 }),
        a("over5", "More than 5 years", "Mai mult de 5 ani", { value: 4.5 }),
      ],
    },
  ],
};
export type Level = {
  sportId: string;
  level: number;
  surveyLevel: number;
  adjustment: number;
  band: { from: number; name: string; description: string };
  surveyedAt: string;
  surveyVersion: number;
  currentSurveyVersion: number;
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
  /** The sports whose position you chose by hand: a survey answer does not replace it (COURTAL-195). */
  positionsByHand?: string[];
  /** Answers GET /level-surveys with an error while true. */
  failSurvey: boolean;
  /** Surveys in place of the version 1 ones, by sport (COURTAL-181). */
  surveys?: Record<string, SurveyContent>;
  /** Answers the next survey sent with 409 survey-changed while true, then serves this survey for the sport. */
  changeSurvey?: { sportId: string; to: SurveyContent };
};

const round = (level: number) => Math.round(level * 10) / 10;

/** A sport's survey content: a test's own, or version 1. */
function contentOf(sportId: string, server?: Pick<LevelServer, "surveys">): SurveyContent {
  return server?.surveys?.[sportId] ?? { version: 1, questions: content.sports[sportId] };
}

/** A sport's survey as the API gives it: the texts in one language, without the scoring. */
export function survey(sportId: string, language: Language = "en", server?: Pick<LevelServer, "surveys">) {
  const ro = language === "ro";
  const { version, questions } = contentOf(sportId, server);
  return {
    sportId,
    version,
    questions: questions.map((question) => ({
      id: question.id,
      text: question[language],
      scored: question.scored ?? true,
      note: (ro ? question.noteRo : question.noteEn) ?? null,
      showIf: question.showIf
        ? { questionId: question.showIf.question, answerIds: question.showIf.answers }
        : null,
      answers: question.answers.map((answer) => ({
        id: answer.id,
        text: answer[language],
        description: (ro ? answer.descriptionRo : answer.descriptionEn) ?? null,
        positionId: answer.positionId ?? null,
      })),
    })),
  };
}

/**
 * The level a set of answers gives, as docs/level-survey.md says: only the shown questions, context ones not
 * scored, limits on the named questions, the weighted average at least the highest floor and at most the
 * lowest cap, rounded to 0.1.
 */
export function score(
  sportId: string,
  answers: { questionId: string; answerId: string }[],
  server?: Pick<LevelServer, "surveys">,
): number {
  const chosen = new Map(answers.map((answer) => [answer.questionId, answer.answerId]));
  const picked = contentOf(sportId, server)
    .questions.filter((question) => (question.scored ?? true) && chosen.has(question.id))
    .map((question) => ({
      question,
      answer: question.answers.find((one) => one.id === chosen.get(question.id))!,
    }));
  const limits = new Map<string, number>();
  for (const { answer } of picked) {
    for (const id of answer.limit?.questions ?? []) {
      limits.set(id, Math.min(limits.get(id) ?? 7, answer.limit!.max));
    }
  }
  let sum = 0;
  let weights = 0;
  let cap = 7;
  let floor = 0;
  for (const { question, answer } of picked) {
    const limit = limits.get(question.id) ?? 7;
    if ((question.weight ?? 0) > 0) {
      sum += question.weight! * Math.min(answer.value ?? 0, limit);
      weights += question.weight!;
    }
    cap = Math.min(cap, answer.cap ?? 7);
    floor = Math.max(floor, Math.min(answer.floor ?? 0, limit));
  }
  return round(Math.max(0, Math.min(cap, Math.max(floor, weights ? sum / weights : 0))));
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
  surveyVersion = 1,
  currentSurveyVersion = surveyVersion,
): Level {
  const level = round(Math.max(0, Math.min(7, surveyLevel + adjustment)));
  return {
    sportId,
    level,
    surveyLevel,
    adjustment,
    band: band(level, language),
    surveyedAt: "2026-12-10T12:00:00Z",
    surveyVersion,
    currentSurveyVersion,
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
    return route.fulfill({ json: survey(sportId, language, server) });
  });
  await page.route("**/api/v1/me/levels/*/survey", (route) => {
    record(route);
    if (server.failWrites) return route.fulfill(problem);
    const sportId = sportOf(route);
    if (server.changeSurvey?.sportId === sportId) {
      server.surveys = { ...server.surveys, [sportId]: server.changeSurvey.to };
      server.changeSurvey = undefined;
      return route.fulfill({
        status: 409,
        contentType: "application/problem+json",
        json: { type: "survey-changed", status: 409 },
      });
    }
    const { answers } = route.request().postDataJSON() as {
      answers: { questionId: string; answerId: string }[];
    };
    const level = score(sportId, answers, server);
    const version = contentOf(sportId, server).version;
    const kept = keep(levelOf(sportId, level, 0, language, version));
    // An answer such as "In goal" sets the position, unless you chose one by hand (submitLevelSurvey).
    const position = contentOf(sportId, server)
      .questions.map((question) => {
        const chosen = answers.find((one) => one.questionId === question.id)?.answerId;
        return question.answers.find((one) => one.id === chosen)?.positionId;
      })
      .find(Boolean);
    if (position && !server.positionsByHand?.includes(sportId)) {
      server.me.sports = server.me.sports.map((sport) =>
        sport.sportId === sportId ? { ...sport, preferredPositionId: position } : sport,
      );
    }
    return route.fulfill({ json: kept });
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
    return route.fulfill({
      json: keep(
        levelOf(
          sportId,
          before.surveyLevel,
          adjustment,
          language,
          before.surveyVersion,
          before.currentSurveyVersion,
        ),
      ),
    });
  });
}
