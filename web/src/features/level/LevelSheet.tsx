"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

import { showToast } from "@/components/chrome";
import { Button, RadioGroup } from "@/components/controls";
import {
  backSheetSteps,
  closeSheet,
  pushSheetStep,
  Sheet,
  useSheetParam,
  useSheetStep,
} from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { format } from "@/i18n/messages";
import { keepDraft, readDraft } from "@/lib/draft";
import { useMe } from "@/lib/me";

import {
  chosenAnswers,
  fromOlderSurvey,
  keepShown,
  levelText,
  movedLevel,
  moveRange,
  shownQuestions,
  sportInText,
  tenths,
  type LevelSurvey,
} from "./level";
import {
  loadSurvey,
  moveLevel,
  refreshPositions,
  reloadMyLevels,
  sendSurvey,
  setMyLevel,
  useMyLevels,
} from "./level-data";
import styles from "./level.module.css";

/** The level sheet in the URL: `?sheet=level:tennis`. */
export const LEVEL_SHEET = "level";

/** How long the slider rests before its level is saved. */
const SAVE_AFTER_MS = 400;

/** Where you are in the sheet: the start, a question by its place among those shown, or your level. */
type Step = "intro" | "result" | number;

/** The answers chosen so far, for one version of a sport's questions. */
type Picked = { version: string | number; answers: Readonly<Record<string, string>> };
const draftName = (sportId: string) => `survey.${sportId}`;

/**
 * A sport's level survey and its result (decision D24, COURTAL-128). One question per screen with a
 * progress bar, then your level with its band and a slider to move it by up to 0.5. A sport whose survey
 * you took opens at your level, where you can move it or take the survey again.
 *
 * Follow-up questions show only after the answer that shows them, and go away with their answer if you go
 * back and change it; the progress bar counts only the questions shown. A context question says it does not
 * change your level (COURTAL-181).
 *
 * Each question is a step of the sheet, so the back button goes one question back, and the answers are kept
 * in this browser until they are sent (COURTAL-319).
 */
export function LevelSheet({ sports }: { sports: readonly { id: string; label: string }[] }) {
  const messages = useMessages();
  const t = messages.level;
  const language = useLanguage();
  const { param, open } = useSheetParam(LEVEL_SHEET);
  const sport = open ? sports.find((one) => one.id === param) : undefined;
  const sportId = sport?.id;
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;
  const levels = useMyLevels(sportId ? me?.id : undefined);
  const mine = sportId ? levels?.find((level) => level.sportId === sportId) : undefined;
  const hasLevel = me?.sports.find((one) => one.sportId === sportId)?.level != null;

  /** The question you are on, from 1; 0 is the start, which follows from whether you have a level. */
  const step = useSheetStep();
  const [chosen, setChosen] = useState<Picked | null>(null);
  const [survey, setSurvey] = useState<{ sportId: string; value: LevelSurvey | null }>();
  const [attempt, setAttempt] = useState(0);
  const [sending, setSending] = useState(false);
  /** Where the slider is, as an adjustment in tenths; null while it is where your saved level is. */
  const [moved, setMoved] = useState<number | null>(null);

  // The sheet starts again each time it opens, and for each sport.
  const userId = me?.id;
  const current = sportId && userId ? `${userId}:${sportId}` : undefined;
  const [shown, setShown] = useState<string>();
  if (shown !== current) {
    setShown(current);
    setChosen(sportId && userId ? (readDraft(draftName(sportId), userId) as Picked | null) : null);
    setMoved(null);
  }
  // Once the survey is sent, the sheet goes back to its start, which is your level.
  const [seenStep, setSeenStep] = useState(step);
  if (seenStep !== step) {
    setSeenStep(step);
    setSending(false);
  }

  const start: Step | "loading" | "failed" = !me
    ? "loading"
    : mine
      ? "result"
      : hasLevel && levels === undefined
        ? "loading"
        : hasLevel && levels === null
          ? "failed"
          : "intro";

  // The questions are fetched once the sheet shows the start or a question.
  const needsSurvey = !!sportId && (step > 0 || start === "intro");
  const questions = survey && survey.sportId === sportId ? survey.value : undefined;
  // Answers to older questions do not count.
  const picked = questions && chosen?.version === questions.version ? chosen.answers : {};
  const shownNow = questions ? shownQuestions(questions, picked) : [];
  const total = shownNow.length;
  // Never past a question without an answer, such as with the Forward button after changing one.
  const unanswered = shownNow.findIndex((one) => !picked[one.id]);
  const furthest = unanswered === -1 ? total - 1 : unanswered;
  const view: Step | "loading" | "failed" =
    step === 0 ? start : !me ? "loading" : questions ? Math.max(0, Math.min(step - 1, furthest)) : step - 1;
  useEffect(() => {
    if (!sportId || !needsSurvey) return;
    let current = true;
    void loadSurvey(sportId).then((value) => current && setSurvey({ sportId, value }));
    return () => {
      current = false;
    };
  }, [sportId, needsSurvey, attempt]);

  // After a step, focus goes to the new screen, so it is read out and Tab starts at its top.
  const body = useRef<HTMLDivElement>(null);
  const before = useRef(view);
  useEffect(() => {
    const was = before.current;
    before.current = view;
    if (open && was !== view && (typeof was === "number" || typeof view === "number")) body.current?.focus();
  }, [view, open]);

  /** Keeps the answers here and in this browser; null forgets them. */
  function choose(next: Picked | null) {
    setChosen(next);
    if (sportId && userId) keepDraft(draftName(sportId), userId, next);
  }

  /*
   * The slider saves a moment after it rests, one save after the other so the last one wins. A save still
   * waiting goes out when the sheet closes.
   */
  const waiting = useRef<{ sportId: string; adjustment: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const saves = useRef<Promise<unknown>>(Promise.resolve());
  const failedText = useRef(t.moveFailed);
  useEffect(() => {
    failedText.current = t.moveFailed;
  }, [t.moveFailed]);
  function saveNow() {
    window.clearTimeout(timer.current);
    const save = waiting.current;
    if (!save) return;
    waiting.current = null;
    saves.current = saves.current.then(async () => {
      const level = await moveLevel(save.sportId, save.adjustment / 10);
      if (level) {
        setMyLevel(level);
      } else {
        showToast(failedText.current);
        // Back to the saved level, unless the slider has moved again since.
        if (!waiting.current) setMoved(null);
      }
    });
  }
  function move(adjustment: number) {
    if (!sportId) return;
    setMoved(adjustment);
    waiting.current = { sportId, adjustment };
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(saveNow, SAVE_AFTER_MS);
  }
  const saveNowRef = useRef(saveNow);
  useEffect(() => {
    saveNowRef.current = saveNow;
  });
  useEffect(() => () => saveNowRef.current(), [sportId]);

  const question = typeof view === "number" ? shownNow[view] : undefined;
  const answer = question ? picked[question.id] : undefined;
  const last = typeof view === "number" && view === total - 1;

  async function next() {
    if (typeof view !== "number" || !questions || !sportId || !answer || sending) return;
    if (!last) {
      pushSheetStep(view + 2);
      return;
    }
    const answers = chosenAnswers(questions, picked);
    if (!answers) return;
    setSending(true);
    const level = await sendSurvey(sportId, questions.version, answers);
    if (level === "changed") {
      // The sport's questions changed while you answered: load the new ones and start again.
      showToast(t.surveyChanged);
      choose(null);
      setAttempt((n) => n + 1);
      backSheetSteps();
      return;
    }
    if (!level) {
      setSending(false);
      showToast(t.sendFailed);
      return;
    }
    setMyLevel(level);
    void refreshPositions();
    setMoved(null);
    choose(null);
    backSheetSteps();
  }

  function again() {
    choose(null);
    setMoved(null);
    pushSheetStep(1);
  }

  let content = null;
  let footer = null;

  if (!sport && open) {
    content = <p className={styles.note}>{t.surveyFailed}</p>;
  } else if (view === "failed") {
    content = <p className={styles.note}>{t.levelFailed}</p>;
    footer = (
      <Button fullWidth onClick={reloadMyLevels}>
        {t.tryAgain}
      </Button>
    );
  } else if (view === "intro") {
    content = (
      <>
        <p className={styles.intro}>{t.intro}</p>
        {questions === null ? <p className={styles.note}>{t.surveyFailed}</p> : null}
      </>
    );
    footer =
      questions === null ? (
        <Button fullWidth onClick={() => setAttempt((n) => n + 1)}>
          {t.tryAgain}
        </Button>
      ) : (
        <Button fullWidth disabled={!questions?.questions.length} onClick={() => pushSheetStep(1)}>
          {t.start}
        </Button>
      );
  } else if (typeof view === "number" && questions === null) {
    content = <p className={styles.note}>{t.surveyFailed}</p>;
    footer = (
      <Button fullWidth onClick={() => setAttempt((n) => n + 1)}>
        {t.tryAgain}
      </Button>
    );
  } else if (typeof view === "number" && question && sportId) {
    const place = format(t.questionOf, { n: view + 1, total });
    content = (
      <>
        <p className={styles.place} aria-hidden="true">
          {place}
        </p>
        <div
          className={styles.progress}
          role="progressbar"
          aria-label={place}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={view + 1}
          aria-valuetext={place}
        >
          <span style={{ width: `${((view + 1) / total) * 100}%` }} />
        </div>
        {question.note ? <p className={styles.questionNote}>{question.note}</p> : null}
        <RadioGroup
          key={question.id}
          className={styles.question}
          legend={
            question.scored ? (
              question.text
            ) : (
              <>
                {question.text}
                <span className={styles.contextNote}>{t.contextNote}</span>
              </>
            )
          }
          name={`level-${sportId}-${question.id}`}
          options={question.answers.map((one) => ({
            value: one.id,
            label: one.description ? (
              <>
                {one.text}
                <span className={styles.answerNote}>{one.description}</span>
              </>
            ) : (
              one.text
            ),
          }))}
          value={answer ?? null}
          onChange={(value) =>
            questions &&
            choose({
              version: questions.version,
              answers: keepShown(questions, { ...picked, [question.id]: value }),
            })
          }
        />
      </>
    );
    footer = (
      <div className={styles.steps}>
        <Button
          variant="white"
          className={styles.back}
          disabled={sending}
          onClick={() => backSheetSteps(step - view)}
        >
          {t.back}
        </Button>
        <Button
          className={styles.next}
          disabled={!answer || sending}
          aria-busy={sending || undefined}
          onClick={next}
        >
          {last ? t.seeLevel : t.next}
        </Button>
      </div>
    );
  } else if (view === "result" && mine) {
    const range = moveRange(mine.surveyLevel);
    const adjustment = Math.min(range.max, Math.max(range.min, moved ?? tenths(mine.adjustment)));
    const level = movedLevel(mine.surveyLevel, adjustment);
    const fill = range.max === range.min ? 0 : ((adjustment - range.min) / (range.max - range.min)) * 100;
    content = (
      <>
        <div className={styles.result}>
          <p className={styles.number}>
            <span className={styles.hidden}>{t.yourLevel} </span>
            {levelText(level, language)}
          </p>
          <p className={styles.band}>{mine.band.name}</p>
          <p className={styles.bandText}>{mine.band.description}</p>
        </div>
        {fromOlderSurvey(mine) && sport ? (
          <p className={styles.newSurvey}>
            {format(t.newSurveyNote, { sport: sportInText(sport.label, language) })}
          </p>
        ) : null}
        <div className={styles.move}>
          <label htmlFor="level-move" className={styles.moveLabel}>
            {format(t.move, { n: levelText(0.5, language) })}
          </label>
          <input
            id="level-move"
            type="range"
            className={styles.slider}
            min={range.min}
            max={range.max}
            step={1}
            value={adjustment}
            disabled={range.max === range.min}
            aria-valuetext={levelText(level, language)}
            style={{ "--at": `${fill}%` } as CSSProperties}
            onChange={(event) => move(Number(event.target.value))}
          />
          <div className={styles.ends} aria-hidden="true">
            <span>{levelText(movedLevel(mine.surveyLevel, range.min), language)}</span>
            <span>{levelText(movedLevel(mine.surveyLevel, range.max), language)}</span>
          </div>
        </div>
        <button type="button" className={styles.again} onClick={again}>
          {fromOlderSurvey(mine) ? t.newSurvey : t.again}
        </button>
      </>
    );
    footer = (
      <Button
        fullWidth
        onClick={() => {
          saveNow();
          closeSheet();
        }}
      >
        {t.done}
      </Button>
    );
  }

  return (
    <Sheet
      name={LEVEL_SHEET}
      title={sport ? format(t.title, { sport: sportInText(sport.label, language) }) : t.titlePlain}
      closeLabel={messages.sheet.close}
      height={92}
      desktop="dialog"
      footer={footer}
    >
      <div ref={body} tabIndex={-1} className={styles.body} aria-busy={view === "loading" || undefined}>
        {content}
      </div>
    </Sheet>
  );
}
