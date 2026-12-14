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

/**
 * The answers to send, in the survey's order, or null while a question has none. An answer that is not one
 * of its question's (from an older copy of the survey) counts as none.
 */
export function chosenAnswers(
  survey: LevelSurvey,
  picked: Readonly<Record<string, string>>,
): LevelChoice[] | null {
  const choices: LevelChoice[] = [];
  for (const question of survey.questions) {
    const answerId = picked[question.id];
    if (!question.answers.some((answer) => answer.id === answerId)) return null;
    choices.push({ questionId: question.id, answerId });
  }
  return choices;
}

/** A sport's name inside a sentence: "tennis" in "Your tennis level". */
export function sportInText(label: string, language: Language): string {
  return label.toLocaleLowerCase(LANGUAGE_LOCALE[language]);
}
