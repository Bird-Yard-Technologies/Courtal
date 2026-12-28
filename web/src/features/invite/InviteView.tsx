"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useEffectEvent, useId, useRef, useState, useSyncExternalStore } from "react";

import { SPORT_IMAGES, type SportId } from "@/components/cards/sport-images";
import { Wordmark } from "@/components/chrome/Wordmark";
import { Button, buttonClassName, RadioGroup, TimeTile } from "@/components/controls";
import { format } from "@/i18n/messages";
import { useLanguage, useMessages } from "@/i18n/client";
import { browserApi } from "@/lib/api/browser";
import { bucharestDate, bucharestTime } from "@/lib/dates";
import { rememberJoin, takeJoin } from "@/lib/join-later";
import { isLanguage } from "@/lib/language";
import type { InviteReference } from "@/lib/reference";
import { useMe } from "@/lib/me";
import { navigation, signedInHint } from "@/lib/session";
import { welcomeAddress } from "@/lib/session-paths";
import { ConfirmEmailToHear } from "@/features/auth/ConfirmEmailLine";
import { SIGN_UP_SHEET } from "@/features/auth/sheet-names";

import {
  calendarUrl,
  cleanPick,
  type Invite,
  inviteAddress,
  inviteState,
  type InviteState,
  isPast,
  joinBody,
  joinedLine,
  joinLabel,
  mapsUrl,
  type Pick,
  spotRows,
  spotsLeft,
  timeTiles,
  venueLine,
  waitPosition,
  whenLine,
} from "./invite";
import { SameTime } from "../booking/SameTime";

import { joinInvite, loadInvite, stopWaiting, waitInvite } from "./invite-api";
import styles from "./invite.module.css";

const noSubscribe = () => () => {};
let opened: number | undefined;

/**
 * When the page was opened, read in the browser only: the server's page never decides by its own clock
 * that a game is over.
 */
function useNow(): number | null {
  return useSyncExternalStore(
    noSubscribe,
    () => (opened ??= Date.now()),
    () => null,
  );
}

/** The API's reasons that end the page's choices, and the state each one leads to. */
const ENDED: Partial<Record<string, InviteState>> = {
  "game-full": "full",
  "game-cancelled": "cancelled",
  "game-past": "past",
};

export type InviteViewProps = {
  code: string;
  /** The invite as the server read it, without the visitor's own place in the game. */
  invite: Invite;
  reference: InviteReference;
  /** What the visitor chose before signing up, from the page's address. */
  pick: Pick;
};

/**
 * The invite page (screenshot 11-invite): who invited you, the game, the spots to pick from and Join game.
 * Joining needs an account (decision D2): a signed-out visitor goes to Welcome and comes back with the
 * spot still picked.
 */
export function InviteView({ code, invite: initial, reference, pick: initialPick }: InviteViewProps) {
  const texts = useMessages();
  const t = texts.invite;
  const language = useLanguage();
  const now = useNow();
  const timesHeading = useId();
  const notesHeading = useId();
  const playersHeading = useId();

  const [invite, setInvite] = useState(initial);
  const [gone, setGone] = useState(false);
  const [pick, setPick] = useState(initialPick);
  const [joined, setJoined] = useState<"accepted" | "requested" | null>(null);
  const [joinedGame, setJoinedGame] = useState<string | null>(null);
  const [ended, setEnded] = useState<InviteState | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const doneTitle = useRef<HTMLHeadingElement>(null);

  const { me } = useMe();
  const toConfirm = !!me && me.emailConfirmedAt === null;

  // Join game leaves the page once the visitor is in: the keyboard goes on from "You're in.".
  useEffect(() => {
    if (!joined) return;
    doneTitle.current?.focus({ preventScroll: true });
  }, [joined]);

  // As high as it goes: the buttons at the bottom of a short phone would cover it, or the line about the email below
  // it, which comes once the new account is read (COURTAL-430).
  useEffect(() => {
    if (joined) doneTitle.current?.scrollIntoView({ block: "start" });
  }, [joined, toConfirm]);

  /** Reads the invite again: I joined, or the API refused because the game changed while the page was open. */
  async function refresh(): Promise<Invite | null> {
    const loaded = await loadInvite(browserApi(), code, language);
    if (loaded.kind === "ok") setInvite(loaded.invite);
    if (loaded.kind === "missing") setGone(true);
    return loaded.kind === "ok" ? loaded.invite : null;
  }

  const chosen = cleanPick(invite, pick);

  function toWelcome(expired: boolean) {
    const { pathname } = window.location;
    const first = pathname.split("/")[1];
    let address = welcomeAddress(inviteAddress(pathname, chosen), {
      expired,
      ...(isLanguage(first) ? { language: first } : {}),
    });
    // New visitors are the usual case, so Create account opens at once; it leads to Sign in too.
    if (!expired) address += `${address.includes("?") ? "&" : "?"}sheet=${SIGN_UP_SHEET}`;
    navigation.open(address);
  }

  async function send(asked: NonNullable<ReturnType<typeof joinBody>>) {
    setBusy(true);
    setProblem(null);
    const outcome = await joinInvite(browserApi(), code, asked);
    if (outcome.ok) {
      setJoined(outcome.result.status);
      setJoinedGame(outcome.result.gameId);
      setBusy(false);
      // The names and the spots, now with me among them.
      void refresh();
      return;
    }
    if (outcome.why === "sign-in") {
      toWelcome(true);
      return;
    }
    if (outcome.why === "missing") {
      setGone(true);
    } else if (outcome.why === "failed") {
      setProblem(t.failed);
    } else {
      // The game changed while the page was open: show it as it is now.
      const latest = await refresh();
      if (outcome.why === "position-full") {
        setProblem(t.positionFull);
      } else if (outcome.why === "already-joined") {
        if (!latest?.myStatus) setJoined(invite.linkJoin === "approval" ? "requested" : "accepted");
      } else if (outcome.why === "already-member") {
        // The page now shows the way to the game, unless it could not be read again.
        if (!latest?.groupMember) setProblem(t.failed);
      } else {
        setEnded(ENDED[outcome.why] ?? null);
      }
    }
    setBusy(false);
  }

  /** Waits for a spot of a full game or position (COURTAL-424). */
  async function sendWait(positionId: string | null) {
    setBusy(true);
    setProblem(null);
    const outcome = await waitInvite(browserApi(), code, positionId);
    if (outcome.ok) {
      setInvite((before) => ({ ...before, myWaitingPlace: outcome.place, gameId: outcome.gameId }));
    } else if (outcome.why === "sign-in") {
      toWelcome(true);
      return;
    } else if (outcome.why === "missing") {
      setGone(true);
    } else if (outcome.why === "failed") {
      setProblem(t.waitFailed);
    } else if (outcome.why === "request-declined") {
      setProblem(t.cannotWait);
    } else {
      await refresh();
      if (outcome.why === "spot-free") {
        setEnded(null);
        setProblem(t.spotFree);
      } else if (outcome.why !== "already-joined") setEnded(ENDED[outcome.why] ?? null);
    }
    setBusy(false);
  }

  /** Back from signing up or in after tapping Join: it goes on with the choice they made (COURTAL-422). */
  const goOn = useEffectEvent((latest: Invite) => {
    if (takeJoin(`w/${code}`)) {
      const spot = waitPosition(latest, cleanPick(latest, pick));
      const canWait = !latest.myStatus && !latest.groupMember && !latest.myWaitingPlace;
      if (spot !== undefined && canWait && !isPast(latest, new Date())) void sendWait(spot);
      return;
    }
    if (!takeJoin(`g/${code}`) || latest.myStatus || latest.groupMember) return;
    const asked = joinBody(latest, cleanPick(latest, pick));
    if (asked && inviteState(latest, new Date()) === "open") void send(asked);
  });

  // The server read the invite as a signed-out visitor. A signed-in one reads it again here, and the
  // answer says whether they are already in.
  useEffect(() => {
    let current = true;
    const read = () => {
      if (!signedInHint()) return;
      void loadInvite(browserApi(), code, language).then((loaded) => {
        if (!current) return;
        if (loaded.kind === "ok") {
          setInvite(loaded.invite);
          goOn(loaded.invite);
        }
        if (loaded.kind === "missing") setGone(true);
      });
    };
    read();
    // A page the browser kept while the visitor signed up comes back as it was: read it again.
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) read();
    };
    window.addEventListener("pageshow", restored);
    return () => {
      current = false;
      window.removeEventListener("pageshow", restored);
    };
  }, [code, language]);

  if (gone) return <InviteNotice title={t.notFoundTitle} body={t.notFound} />;

  const body = joinBody(invite, chosen);
  // Refused as over at its hour: it has only started.
  const started = ended === "past" && invite.status === "scheduled" && invite.court === "have";
  const state = started
    ? "started"
    : (ended ?? inviteState(invite, now === null ? undefined : new Date(now)));
  const mine = joined ?? invite.myStatus;
  const organiser = mine === "organiser";
  // Anything else the API calls my place in the game counts as being in.
  const place = !mine || organiser ? null : mine === "requested" ? "requested" : "accepted";
  // Those who play find the game from its link also once it has started, and after it.
  const inIt = organiser || place === "accepted";
  const rows = spotRows(invite, reference, t, language);
  const left = spotsLeft(invite, t, language);
  const tiles = timeTiles(invite, reference);
  const over = state === "cancelled" || state === "past";
  const closed = over || state === "started";
  // In the game's group (COURTAL-383): they sign up in the game itself, also when its spots are taken.
  const member = !closed && !mine && invite.groupMember === true;
  const waiting = !closed && !mine && !member ? (invite.myWaitingPlace ?? null) : null;
  // A full game can be waited for (COURTAL-424): then its positions are still there to pick.
  const canWait = !closed && !mine && !member && !waiting && invite.waitingList === true;
  const waitFor = canWait ? waitPosition(invite, chosen) : undefined;
  const waits = canWait && (state === "full" || waitFor !== undefined);
  const choosing =
    !closed &&
    !place &&
    !member &&
    !waiting &&
    (state === "open" || organiser || (state === "full" && canWait));

  async function wait() {
    if (waitFor === undefined || busy) return;
    if (!signedInHint()) {
      rememberJoin(`w/${code}`);
      toWelcome(false);
      return;
    }
    await sendWait(waitFor);
  }

  async function stop() {
    if (busy || !invite.gameId) return;
    setBusy(true);
    setProblem(null);
    if (await stopWaiting(browserApi(), invite.gameId)) {
      setInvite((before) => ({ ...before, myWaitingPlace: null, spotOffered: false }));
      await refresh();
    } else setProblem(t.waitFailed);
    setBusy(false);
  }

  async function join() {
    if (!body || busy) return;
    if (!signedInHint()) {
      rememberJoin(`g/${code}`);
      toWelcome(false);
      return;
    }
    await send(body);
  }

  const gameId = joinedGame ?? invite.gameId;
  const timed = invite.court === "have" && !!invite.startsAt;

  return (
    <div className={styles.column}>
      <div className={styles.body}>
        <div className={styles.card}>
          <Image
            src={SPORT_IMAGES[invite.sportId as SportId] ?? SPORT_IMAGES.football}
            alt=""
            className={styles.cardImage}
            sizes="(min-width: 480px) 440px, 100vw"
            priority
          />
          <div className={styles.cardShade} />
          <div className={styles.cardText}>
            <Wordmark width={104} height={37} label="Courtal" />
            <p className={styles.invited}>{format(t.invited, { name: invite.organiserFirstName })}</p>
            <h1 className={styles.title}>{invite.title}</h1>
            <p className={styles.when}>{whenLine(invite, reference, texts.share, language)}</p>
            <p className={styles.venue}>{venueLine(invite, reference, texts.share)}</p>
          </div>
        </div>

        {state === "cancelled" ? <p className={styles.notice}>{t.cancelled}</p> : null}
        {state === "past" ? <p className={styles.notice}>{t.past}</p> : null}
        {state === "started" ? <p className={styles.notice}>{t.started}</p> : null}
        {state === "full" && !place && !organiser && !member && !waiting ? (
          <p className={styles.notice}>
            {t.gameFull}
            {canWait ? ` ${t.waitHint}` : null}
          </p>
        ) : null}
        <div aria-live="polite">
          {waiting ? (
            <div className={styles.waiting}>
              <p className={styles.waitingPlace}>
                {invite.spotOffered ? t.spotOffered : format(t.waitingPlace, { n: waiting })}
              </p>
              <p className={styles.notes}>
                {!invite.spotOffered
                  ? t.waitingNote
                  : invite.linkJoin === "approval"
                    ? t.spotOfferedAsk
                    : t.spotOfferedNote}
              </p>
              <ConfirmEmailToHear />
            </div>
          ) : null}
        </div>

        {/* Who plays already, by first name, and how much room there is (COURTAL-331) */}
        {!over && invite.players.length > 0 ? (
          <section className={styles.section} aria-labelledby={playersHeading}>
            <div className={styles.playersHead}>
              <h2 id={playersHeading} className={`text-label ${styles.sectionTitle}`}>
                {t.whosIn}
              </h2>
              {left && !closed ? <p className={styles.left}>{left}</p> : null}
            </div>
            <p className={styles.notes}>{invite.players.map((p) => p.firstName).join(", ")}</p>
          </section>
        ) : null}

        {/* The organiser's own words (COURTAL-214): plain text with its lines, never links. */}
        {!over && invite.notes ? (
          <section className={styles.section} aria-labelledby={notesHeading}>
            <h2 id={notesHeading} className={`text-label ${styles.sectionTitle}`}>
              {t.notes}
            </h2>
            <p className={styles.notes}>{invite.notes}</p>
          </section>
        ) : null}

        {choosing && rows.length > 0 ? (
          <RadioGroup
            className={styles.section}
            legend={t.pickSpot}
            name="spot"
            value={chosen.positionId}
            onChange={(positionId) => {
              setProblem(null);
              setPick({ ...chosen, positionId });
            }}
            options={rows.map((row) => ({
              value: row.positionId,
              label: row.label,
              detail: row.detail,
              disabled: row.full && !canWait,
            }))}
          />
        ) : null}

        {choosing && tiles.length > 0 ? (
          <div className={styles.section} role="group" aria-labelledby={timesHeading}>
            <h2 id={timesHeading} className={`text-label ${styles.sectionTitle}`}>
              {t.whenCanYouPlay}
            </h2>
            <div className={styles.tiles}>
              {tiles.map((tile) => {
                const on = chosen.times.includes(tile.id);
                return (
                  <TimeTile
                    key={tile.id}
                    title={tile.title}
                    detail={tile.detail}
                    pressed={on}
                    onClick={() =>
                      setPick({
                        ...chosen,
                        times: on ? chosen.times.filter((id) => id !== tile.id) : [...chosen.times, tile.id],
                      })
                    }
                  />
                );
              })}
            </div>
          </div>
        ) : null}

        <div aria-live="polite">
          {!over && place && !(closed && place === "requested") ? (
            <div className={styles.done}>
              <div className={styles.check} aria-hidden="true">
                <svg width="30" height="30" viewBox="0 0 24 24">
                  <path
                    d="m5 12.5 4.5 4.5L19 7.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <h2 ref={doneTitle} tabIndex={-1} className={styles.doneTitle}>
                {place === "accepted" ? t.youreIn : t.asked}
              </h2>
              <p className={styles.doneLine}>{joinedLine(invite, place, reference, texts, language)}</p>
              {closed ? null : <ConfirmEmailToHear />}
            </div>
          ) : null}
        </div>
      </div>

      <div className={styles.footer}>
        {problem ? (
          <p role="alert" className={styles.problem}>
            {problem}
          </p>
        ) : null}
        {member ? <p className={styles.yours}>{t.groupMember}</p> : null}
        {choosing && organiser ? <p className={styles.yours}>{t.yours}</p> : null}
        {choosing && !organiser && invite.court === "have" && invite.startsAt ? (
          <SameTime
            day={bucharestDate(invite.startsAt)}
            time={bucharestTime(invite.startsAt)}
            lengthMinutes={invite.lengthMinutes}
            exceptGameId={invite.gameId ?? undefined}
          />
        ) : null}
        {waits ? (
          <Button fullWidth disabled={waitFor === undefined || busy} onClick={wait}>
            {t.wait}
          </Button>
        ) : null}
        {waiting ? (
          <Button variant="white" fullWidth disabled={busy} onClick={stop}>
            {t.stopWaiting}
          </Button>
        ) : null}
        {choosing && !organiser && !waits ? (
          <Button fullWidth disabled={!body || busy} onClick={join}>
            {joinLabel(invite, t)}
          </Button>
        ) : null}
        {/* The way on: into the game when you are in it or asked, else into the app (COURTAL-316). */}
        {gameId && (inIt ? state !== "cancelled" : !closed && (mine || member || waiting)) ? (
          <a className={buttonClassName({ fullWidth: true })} href={`/games?sheet=game:${gameId}`}>
            {t.openGame}
          </a>
        ) : !choosing ? (
          <Link className={buttonClassName({ fullWidth: true })} href="/games">
            {t.openApp}
          </Link>
        ) : null}
        {!closed && place === "accepted" && timed ? (
          <a
            className={buttonClassName({ variant: "white", fullWidth: true })}
            href={calendarUrl(code)}
            download
          >
            {t.addToCalendar}
          </a>
        ) : null}
        {!closed && place === "accepted" && timed && invite.venueName ? (
          <a
            className={buttonClassName({ variant: "white", size: "medium", fullWidth: true })}
            href={mapsUrl(invite.venueName, reference.city)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle cx="12" cy="9.5" r="2.5" fill="none" stroke="currentColor" strokeWidth="2" />
            </svg>
            {t.maps}
          </a>
        ) : null}
      </div>
    </div>
  );
}

/** A page with one or two plain sentences: a link that leads to no game, or a game that did not load. */
export function InviteNotice({ title, body }: { title: string; body: string }) {
  const t = useMessages().invite;
  return (
    <div className={styles.column}>
      <div className={styles.lone}>
        <h1 className="text-screen-title">{title}</h1>
        <p className="text-secondary">{body}</p>
        <Link className={`${buttonClassName({ fullWidth: true })} ${styles.loneAction}`} href="/">
          {t.openApp}
        </Link>
      </div>
    </div>
  );
}
