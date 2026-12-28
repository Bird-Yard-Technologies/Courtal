"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { showToast } from "@/components/chrome";
import { Button, buttonClassName, LoadFailed } from "@/components/controls";
import { Sheet, useSheetStack } from "@/components/sheet";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { spokenDate } from "@/lib/dates";

import styles from "./assistant.module.css";
import { clock, shownLines, type Talk } from "./conversation";
import { MicrophoneIcon } from "./MicrophoneIcon";
import { useTalk, type Stage } from "./use-talk";
import { ASSISTANT_SHEET, takeStart, useVoice, type Voice } from "./use-voice";

const MAX_TEXT = 500;

/**
 * Talking to Courtal's assistant (COURTAL-306), on phones and desktop: it listens, talks back and shows what was said.
 * Before it books, moves or cancels anything, a card shows what and for how much, with a yes and a no. A player
 * without a microphone types.
 */
export function AssistantSheet() {
  const messages = useMessages();
  const t = messages.assistant;
  const open = useSheetStack().includes(ASSISTANT_SHEET);
  const voice = useVoice(open);
  const { stage, talk, microphone, start, stop, type, answer } = useTalk(open);

  const startRef = useRef(start);
  useEffect(() => {
    startRef.current = start;
  });
  useEffect(() => {
    // A tap on the button starts it at once.
    if (open && takeStart()) startRef.current(true);
  }, [open]);

  const talking = stage.name === "talking";
  return (
    <Sheet
      name={ASSISTANT_SHEET}
      title={t.title}
      closeLabel={messages.sheet.close}
      footer={talking ? <Composer onSend={type} /> : undefined}
    >
      {voice === null ? <LoadFailed className={styles.text} text={t.loadFailed} /> : null}
      {voice && !voice.available ? <p className={styles.text}>{t.off}</p> : null}
      {stage.name === "connecting" ? <Orb phase="connecting" label={t.connecting} /> : null}
      {talking ? (
        <>
          <Orb
            phase={talk.phase}
            label={microphone || talk.phase !== "listening" ? t[talk.phase] : t.typeHere}
          />
          <TimeLeft endsAt={stage.endsAt} />
          {!microphone ? <p className={styles.note}>{t.noMicrophone}</p> : null}
          <Words talk={talk} />
          {talk.link ? <VenueLink link={talk.link} /> : null}
          {talk.question ? <Question question={talk.question} onAnswer={answer} /> : null}
          <button type="button" className={styles.stop} onClick={stop}>
            {t.stop}
          </button>
          {talk.lines.length === 0 ? <p className={styles.note}>{t.privacy}</p> : null}
        </>
      ) : null}
      {voice?.available && (stage.name === "ready" || stage.name === "ended") ? (
        <>
          <Ending stage={stage} />
          {stage.name === "ended" ? <Words talk={talk} /> : null}
          {stage.name === "ended" && talk.link ? <VenueLink link={talk.link} /> : null}
          {voice.secondsLeft > 0 ? (
            <>
              {stage.name === "ready" ? <p className={styles.text}>{t.intro}</p> : null}
              <div className={styles.buttons}>
                <Button fullWidth onClick={() => start(true)}>
                  <MicrophoneIcon size={20} />
                  {stage.name === "ready" ? t.talk : t.talkAgain}
                </Button>
                <Button fullWidth variant="fresh" onClick={() => start(false)}>
                  {t.typeInstead}
                </Button>
              </div>
              <p className={styles.note}>{t.privacy}</p>
              <p className={styles.note}>{format(t.timeLeft, { time: clock(voice.secondsLeft) })}</p>
            </>
          ) : (
            <Limit voice={voice} />
          )}
        </>
      ) : null}
    </Sheet>
  );
}

function Orb({ phase, label }: { phase: Talk["phase"] | "connecting"; label: string }) {
  return (
    <div className={styles.orbRow}>
      <span className={styles.orb} data-phase={phase} aria-hidden="true">
        <MicrophoneIcon size={34} />
      </span>
      <p className={styles.phase}>{label}</p>
    </div>
  );
}

function TimeLeft({ endsAt }: { endsAt: number }) {
  const t = useMessages().assistant;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <p className={styles.timer}>{format(t.timeLeft, { time: clock(Math.ceil((endsAt - now) / 1000)) })}</p>
  );
}

/** What was said. Not read out by screen readers: the assistant speaks, and two voices at once help nobody. */
function Words({ talk }: { talk: Talk }) {
  const t = useMessages().assistant;
  const last = useRef<HTMLLIElement>(null);
  const lines = shownLines(talk);
  const length = lines.reduce((sum, line) => sum + line.text.length, 0);
  useEffect(() => {
    last.current?.scrollIntoView({ block: "nearest" });
  }, [length]);
  if (lines.length === 0) return null;
  return (
    <ol className={styles.words} aria-label={t.said}>
      {lines.map((line, i) => (
        <li key={line.id} ref={i === lines.length - 1 ? last : undefined} className={styles[line.who]}>
          <span className={styles.who}>{line.who === "you" ? t.you : t.name}</span>
          {line.text}
        </li>
      ))}
    </ol>
  );
}

/** A venue that is booked on its own page. */
function VenueLink({ link }: { link: NonNullable<Talk["link"]> }) {
  const t = useMessages().assistant;
  return (
    <a
      className={buttonClassName({ variant: "fresh", fullWidth: true })}
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {format(t.bookAt, { venue: link.venue })}
    </a>
  );
}

function Question({
  question,
  onAnswer,
}: {
  question: NonNullable<Talk["question"]>;
  onAnswer: (agreed: boolean) => Promise<boolean>;
}) {
  const t = useMessages().assistant;
  const [busy, setBusy] = useState(false);
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    card.current?.scrollIntoView({ block: "nearest" });
  }, [question.responseId]);

  async function send(agreed: boolean) {
    if (busy) return;
    setBusy(true);
    if (!(await onAnswer(agreed))) showToast(t.failed);
    setBusy(false);
  }

  return (
    <section ref={card} className={styles.question} aria-label={t.question}>
      <p className={styles.questionText}>{question.text}</p>
      <div className={styles.answers}>
        <Button
          size="medium"
          variant="fresh"
          aria-disabled={busy || undefined}
          onClick={() => void send(false)}
        >
          {t.no}
        </Button>
        <Button size="medium" aria-disabled={busy || undefined} onClick={() => void send(true)}>
          {t.yes[question.asks]}
        </Button>
      </div>
    </section>
  );
}

function Composer({ onSend }: { onSend: (text: string) => Promise<boolean> }) {
  const t = useMessages().assistant;
  const [draft, setDraft] = useState("");
  const busy = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || busy.current) return;
    busy.current = true;
    setDraft("");
    if (!(await onSend(text))) {
      setDraft((now) => now || text);
      showToast(t.failed);
    }
    busy.current = false;
  }

  return (
    <form className={styles.composer} onSubmit={(event) => void submit(event)}>
      <input
        className={styles.input}
        type="text"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        aria-label={t.message}
        placeholder={t.message}
        maxLength={MAX_TEXT}
        enterKeyHint="send"
        autoComplete="off"
      />
      <button type="submit" className={styles.send} aria-label={t.send}>
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M5 12h13M13 6l6 6-6 6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </form>
  );
}

function Ending({ stage }: { stage: Stage }) {
  const t = useMessages().assistant;
  if (stage.name !== "ended") return null;
  const text = {
    finished: t.finished,
    time: t.finished,
    spent: t.finished,
    limit: null,
    "off-topic": t.offTopic,
    failed: t.lost,
  }[stage.because];
  return text ? (
    <p className={styles.state} role="status">
      {text}
    </p>
  ) : null;
}

/** Nothing left for now: until when, and where to book meanwhile. */
function Limit({ voice }: { voice: Voice }) {
  const t = useMessages().assistant;
  const language = useLanguage();
  const day = voice.resumesOn ? spokenDate(voice.resumesOn, language) : "";
  return (
    <>
      <p className={styles.text}>{format(t.limit[voice.limit ?? "week"], { day })}</p>
      <p className={styles.text}>{t.limitMeanwhile}</p>
      <Link href="/courts" className={`${buttonClassName({ fullWidth: true })} ${styles.courts}`}>
        {t.courts}
      </Link>
    </>
  );
}
