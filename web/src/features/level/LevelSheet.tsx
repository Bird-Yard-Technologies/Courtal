"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

import { showToast } from "@/components/chrome";
import { Button, RadioGroup } from "@/components/controls";
import { closeSheet, Sheet, useSheetParam } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { format } from "@/i18n/messages";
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

/**
 * A sport's level survey and its result (decision D24, COURTAL-128). One question per screen with a
 * progress bar, then your level with its band and a slider to move it by up to 0.5. A sport whose survey
 * you took opens at your level, where you can move it or take the survey again.
 *
 * Follow-up questions show only after the answer that shows them, and go away with their answer if you go
 * back and change it; the progress bar counts only the questions shown. A context question says it does not
 * change your level (COURTAL-181).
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

  /** The step you chose; null until you choose, when it follows from whether you have a level. */
  const [step, setStep] = useState<Step | null>(null);
  const [picked, setPicked] = useState<Readonly<Record<string, string>>>({});
  const [survey, setSurvey] = useState<{ sportId: string; value: LevelSurvey | null }>();
  const [attempt, setAttempt] = useState(0);
  const [sending, setSending] = useState(false);
  /** Where the slider is, as an adjustment in tenths; null while it is where your saved level is. */
  const [moved, setMoved] = useState<number | null>(null);

  // The sheet starts again each time it opens, and for each sport.
  const [shown, setShown] = useState(sportId);
  if (shown !== sportId) {
    setShown(sportId);
    setStep(null);
    setPicked({});
    setSending(false);
    setMoved(null);
  }

  const view: Step | "loading" | "failed" =
    step === "result" && !mine
      ? "loading"
      : (step ??
        (!me
          ? "loading"
          : mine
            ? "result"
            : hasLevel && levels === undefined
              ? "loading"
              : hasLevel && levels === null
                ? "failed"
                : "intro"));

  // The questions are fetched once the sheet shows the start or a question.
  const needsSurvey = !!sportId && (view === "intro" || typeof view === "number");
  const questions = survey && survey.sportId === sportId ? survey.value : undefined;
  useEffect(() => {
    if (!sportId || !needsSurvey) return;
    let current = true;
    void loadSurvey(sportId).then((value) => current && setSurvey({ sportId, value }));
    return () => {
      current = false;
    };
  }, [sportId, needsSurvey, attempt]);

  // After a step you took, focus goes to the new screen, so it is read out and Tab starts at its top.
  const body = useRef<HTMLDivElement>(null);
  const focusNext = useRef(false);
  useEffect(() => {
    if (!focusNext.current) return;
    focusNext.current = false;
    body.current?.focus();
  }, [view]);
  function go(next: Step) {
    focusNext.current = true;
    setStep(next);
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

  const shownNow = questions ? shownQuestions(questions, picked) : [];
  const total = shownNow.length;
  const question = typeof view === "number" ? shownNow[view] : undefined;
  const answer = question ? picked[question.id] : undefined;
  const last = typeof view === "number" && view === total - 1;

  async function next() {
    if (typeof view !== "number" || !questions || !sportId || !answer || sending) return;
    if (!last) {
      go(view + 1);
      return;
    }
    const answers = chosenAnswers(questions, picked);
    if (!answers) return;
    setSending(true);
    const level = await sendSurvey(sportId, questions.version, answers);
    setSending(false);
    if (level === "changed") {
      // The sport's questions changed while you answered: load the new ones and start again.
      showToast(t.surveyChanged);
      setPicked({});
      setAttempt((n) => n + 1);
      go("intro");
      return;
    }
    if (!level) {
      showToast(t.sendFailed);
      return;
    }
    setMyLevel(level);
    void refreshPositions();
    setMoved(null);
    go("result");
  }

  function again() {
    setPicked({});
    setMoved(null);
    go(0);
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
        <Button fullWidth disabled={!questions?.questions.length} onClick={() => go(0)}>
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
            setPicked((before) => {
              const next = { ...before, [question.id]: value };
              return questions ? keepShown(questions, next) : next;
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
          onClick={() => go(view === 0 ? "intro" : view - 1)}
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
