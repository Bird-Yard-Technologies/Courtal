import type { components } from "@/lib/api/schema";
import type { Language } from "@/lib/language";

/** A player's level for one sport, from the survey (decision D24). */
export type PlayerLevel = components["schemas"]["PlayerLevel"];
export type LevelSurvey = components["schemas"]["LevelSurvey"];
export type LevelChoice = components["schemas"]["LevelSurveyChoice"];

const LANGUAGE_LOCALE: Record<Language, string> = { en: "en-GB", ro: "ro-RO" };

/** The scale: 0 to 7, in steps of 0.1. */
export const LEVEL_MAX = 7;
/** How far the result screen's slider moves the survey's level, in tenths: 0.5 each way. */
const MOVE_TENTHS = 5;
/** The bars on Profile's Level card for a level from the survey: one per whole level. */
export const LEVEL_BARS = 7;

/** A level in tenths, as a whole number, so 3.4 + 0.3 is 37 and not 3.6999. */
export function tenths(level: number): number {
  return Math.round(level * 10);
}

/** A level as text, always with one decimal: "3.4" in English, "3,4" in Romanian. */
export function levelText(level: number, language: Language): string {
  return new Intl.NumberFormat(LANGUAGE_LOCALE[language], {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(tenths(level) / 10);
}

/**
 * How far the slider goes for a survey level, as adjustments in tenths: 0.5 each way, less where the scale
 * ends. A survey level of 0.3 goes from -3 to 5.
 */
export function moveRange(surveyLevel: number): { min: number; max: number } {
  const at = tenths(surveyLevel);
  return { min: 0 - Math.min(MOVE_TENTHS, at), max: Math.min(MOVE_TENTHS, LEVEL_MAX * 10 - at) };
}

/** The level after moving the survey's level by an adjustment in tenths. */
export function movedLevel(surveyLevel: number, adjustmentTenths: number): number {
  return (tenths(surveyLevel) + adjustmentTenths) / 10;
}

/** How many of the Level card's bars are green: one per whole level reached, and always at least one. */
export function levelBars(level: number): number {
  return Math.min(LEVEL_BARS, Math.floor(tenths(level) / 10) + 1);
}

export type LevelSurveyQuestion = LevelSurvey["questions"][number];

/**
 * The questions to show for the answers so far, in the survey's order (COURTAL-181). A follow-up shows once
 * its question is shown and was answered with one of the answers in its `showIf`; a follow-up of a hidden
 * question is hidden too, however deep. A question's `showIf` always points to an earlier one.
 */
export function shownQuestions(
  survey: LevelSurvey,
  picked: Readonly<Record<string, string>>,
): LevelSurveyQuestion[] {
  const shown = new Set<string>();
  return survey.questions.filter((question) => {
    const rule = question.showIf;
    const show =
      !rule || (shown.has(rule.questionId) && rule.answerIds.includes(picked[rule.questionId] ?? ""));
    if (show) shown.add(question.id);
    return show;
  });
}

/** The answers without those to questions that are no longer shown, so going back and changing one drops them. */
export function keepShown(
  survey: LevelSurvey,
  picked: Readonly<Record<string, string>>,
): Record<string, string> {
  const kept: Record<string, string> = {};
  for (const question of shownQuestions(survey, picked)) {
    if (picked[question.id] !== undefined) kept[question.id] = picked[question.id];
  }
  return kept;
}

/**
 * The answers to send, in the survey's order, one for each question shown and none for a hidden one, or null
 * while a shown question has none. An answer that is not one of its question's (from an older copy of the
 * survey) counts as none.
 */
export function chosenAnswers(
  survey: LevelSurvey,
  picked: Readonly<Record<string, string>>,
): LevelChoice[] | null {
  const choices: LevelChoice[] = [];
  for (const question of shownQuestions(survey, picked)) {
    const answerId = picked[question.id];
    if (!question.answers.some((answer) => answer.id === answerId)) return null;
    choices.push({ questionId: question.id, answerId });
  }
  return choices;
}

/** Whether a level came from an older survey than the sport's survey now, so the new one can be offered. */
export function fromOlderSurvey(level: Pick<PlayerLevel, "surveyVersion" | "currentSurveyVersion">): boolean {
  return level.currentSurveyVersion > level.surveyVersion;
}

/** A sport's name inside a sentence: "tennis" in "Your tennis level". */
export function sportInText(label: string, language: Language): string {
  return label.toLocaleLowerCase(LANGUAGE_LOCALE[language]);
}
