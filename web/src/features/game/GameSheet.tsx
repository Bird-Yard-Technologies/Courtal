"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { Avatar } from "@/components/cards";
import { SPORT_IMAGES } from "@/components/cards/sport-images";
import { ConfirmDialog, showToast } from "@/components/chrome";
import { Button, LoadFailed, RadioGroup } from "@/components/controls";
import {
  closeSheet,
  closeSheetsThen,
  openSheet,
  Sheet,
  topSheet,
  useSheetParam,
  useSheetStack,
} from "@/components/sheet";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { browserApi, csrfHeaders } from "@/lib/api/browser";
import { useMe } from "@/lib/me";
import { bucharestDate, bucharestTime, longDate } from "@/lib/dates";
import { useToday } from "@/lib/use-today";

import { BOOKING_SHEET, span } from "../booking/booking";
import { SameTime } from "../booking/SameTime";
import { openChat } from "../chat/open-chat";
import { rememberReported, REPORT_SHEET } from "../safety/ReportSheet";
import { reportParam } from "../safety/safety-api";
import { PushAsk } from "../notifications/PushAsk";
import { offerPush } from "../notifications/push-offer";

import {
  askLabel,
  calendarUrl,
  canStillJoin,
  closedNote,
  courtMoved,
  heroDate,
  infoGrid,
  leavingIsLate,
  mapsUrl,
  openCount,
  pickablePositions,
  playerRows,
  preferredPick,
  problemMessage,
  showsPicker,
  waits,
  sportImage,
  spotOffers,
  takesWaiting,
  timeLabel,
  validPick,
  type GameDetail,
  type PlayerRow,
} from "./detail";
import { MyPaymentBlock, PaidBeforeLeaving } from "./CostSplit";
import { noteStatus } from "./my-status";
import { myGamesChanged } from "./my-games";
import { SignUpFooter } from "./SignUpFooter";
import { SpotOfferCard, type SpotOffer } from "./SpotOfferCard";
import { isMine, organiserInfo, personOf, type OrganiserPlayerRow } from "./organiser";
import { repeatOf, unconfirmed } from "./series";
import { useOwnGame } from "./use-own-game";
import { OrganiserBody, OrganiserFooter, useOrganiserActions } from "./OrganiserView";
import { PLAYER_SHEET, rememberPlayer } from "./PlayerSheet";
import type { GameSheetReference } from "./reference";
import { useGameDetail } from "./use-game-detail";
import styles from "./game.module.css";

/** The sheet's name in the URL: `?sheet=game:{gameId}`. */
export const GAME_SHEET = "game";

type Problem = { type?: string };

/** Closes the game's sheet if it is the one on top: never another game's, or a sheet opened over it. */
function closeGame(gameId: string) {
  if (topSheet() === `${GAME_SHEET}:${gameId}`) closeSheet();
}

/**
 * The game sheet (screenshot 15-gamedetail): the game as a player sees it, where they pick a position and
 * ask to join, follow their request, and leave. Tapping a player opens their profile on top.
 *
 * Your own game opens as the organiser sheet instead (screenshot 16-organiser): the same hero and info,
 * then the requests, the players, Cancel game, Share invite and Edit game (see OrganiserView.tsx).
 */
export function GameSheet({ reference }: { reference: GameSheetReference }) {
  const messages = useMessages();
  const t = messages.gameSheet;
  const language = useLanguage();
  const today = useToday();
  const router = useRouter();
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;
  const myId = me?.id;

  const { param: gameId, open } = useSheetParam(GAME_SHEET);
  // Set further down, once the organiser's own game is there: asks for it again while players have yet
  // to confirm, so a confirmation shows on the open sheet.
  const refreshOwn = useRef(() => {});
  const { detail, gone, reload, patch, replace } = useGameDetail(gameId, open, (loaded) => {
    if (noteStatus(loaded.id, loaded.myStatus)) {
      showToast(format(t.accepted, { name: loaded.organiser.firstName }));
      myGamesChanged();
    }
    refreshOwn.current();
  });
  const organiser = useOrganiserActions(detail ?? undefined, { reload, replace, onCancelled: closeGame });

  // Back on your own game from a sheet opened over it, such as Edit game: show it as it is now.
  const mine = !!detail && isMine(detail);
  const stack = useSheetStack();
  const onTop = open && !!gameId && stack.at(-1) === `${GAME_SHEET}:${gameId}`;
  const wasOnTop = useRef(onTop);
  useEffect(() => {
    if (onTop && !wasOnTop.current && mine) void reload();
    wasOnTop.current = onTop;
  }, [onTop, mine, reload]);

  // What only the organiser's API says: the series of a repeating game, and who has not confirmed yet.
  const own = useOwnGame(mine ? gameId : undefined, onTop);
  const repeat = mine ? repeatOf(own.game) : null;
  useEffect(() => {
    refreshOwn.current = () => {
      if (unconfirmed(own.game).size) own.reload();
    };
  });

  const [picks, setPicks] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  // Whether leaving counted as late when Leave was tapped (a group's late time, COURTAL-162).
  const [leaveLate, setLeaveLate] = useState(false);
  const askLeave = (game: GameDetail) => {
    setLeaveLate(leavingIsLate(game, Date.now()));
    setConfirmLeave(true);
  };

  // Your own pick, or before it the position you prefer in this sport, when it is open (COURTAL-195).
  const picked = !detail
    ? null
    : picks[detail.id]
      ? validPick(detail, picks[detail.id], reference)
      : preferredPick(detail, me?.sports ?? [], reference);

  async function ask(game: GameDetail) {
    const { ready } = askLabel(game, picked, reference, t);
    if (!ready || busy) return;
    if (waits(game, picked)) return waitForSpot(game);
    setBusy(true);
    try {
      const api = browserApi();
      const { data, error, response } = await api.POST("/api/v1/games/{gameId}/join-requests", {
        params: { path: { gameId: game.id } },
        body: { positionId: game.positionsEnabled ? picked : null },
        headers: await csrfHeaders(api),
      });
      if (data) {
        // Asked: show it at once, also if the game cannot be loaded again just now.
        patch({ myStatus: "requested" });
        noteStatus(game.id, "requested");
        myGamesChanged();
        // The sheet now asks "Get told when you are accepted?" (COURTAL-80).
        offerPush("asked", game.id);
      } else {
        const message =
          response.status === 401 ? t.signIn : problemMessage((error as Problem)?.type, t.askFailed, t);
        if (message) showToast(message);
      }
      await reload();
    } catch {
      showToast(t.askFailed);
    } finally {
      setBusy(false);
    }
  }

  /** Waits for a spot of a full game or position (COURTAL-424). */
  async function waitForSpot(game: GameDetail) {
    setBusy(true);
    try {
      const api = browserApi();
      const { data, error, response } = await api.POST("/api/v1/games/{gameId}/waiting-list", {
        params: { path: { gameId: game.id } },
        body: { positionId: game.positionsEnabled ? picked : null },
        headers: await csrfHeaders(api),
      });
      if (data) {
        patch({ myStatus: "reserve", myReservePlace: data.place });
        noteStatus(game.id, "reserve");
        myGamesChanged();
      } else {
        const message =
          response.status === 401 ? t.signIn : problemMessage((error as Problem)?.type, t.waitFailed, t);
        if (message) showToast(message);
      }
      await reload();
    } catch {
      showToast(t.waitFailed);
    } finally {
      setBusy(false);
    }
  }

  /** Cancels your request, stops waiting, or leaves the game. */
  async function giveUpSpot(game: GameDetail, kind: "cancel" | "leave") {
    if (busy) return;
    setBusy(true);
    const failed = kind === "cancel" ? t.cancelFailed : t.leaveFailed;
    try {
      if (kind === "cancel") {
        // Cancel and Leave are one call in the API. A request the organiser accepted a moment ago is a
        // spot in the game, and leaving that takes the question first: so look again before cancelling.
        const now = await reload();
        if (now.kind === "failed") {
          showToast(failed);
          return;
        }
        if (now.kind === "gone") {
          closeGame(game.id);
          return;
        }
        // Accepted, or no longer a request: the sheet now shows how things are.
        if (now.detail.myStatus !== game.myStatus) return;
      }
      const api = browserApi();
      const { error, response } = await api.DELETE("/api/v1/games/{gameId}/my-spot", {
        params: { path: { gameId: game.id } },
        headers: await csrfHeaders(api),
      });
      if (response.ok) {
        showToast(
          kind === "leave" ? t.left : game.myStatus === "reserve" ? t.stoppedWaiting : t.requestCancelled,
        );
        // You are out: show it at once, also if the game cannot be loaded again just now.
        patch({ myStatus: null });
        noteStatus(game.id, null);
        myGamesChanged();
        // A game that is not open to everyone is gone once you are out of it.
        if ((await reload()).kind === "gone") closeGame(game.id);
      } else {
        const message = problemMessage((error as Problem | undefined)?.type, failed, t);
        if (message) showToast(message);
        await reload();
      }
    } catch {
      showToast(failed);
    } finally {
      setBusy(false);
    }
  }

  // Offers that someone else took, or that ended (COURTAL-164): gone, or a plain line, until the game is
  // loaded again without them.
  const [lostOffers, setLostOffers] = useState<string[]>([]);
  const [endedOffers, setEndedOffers] = useState<SpotOffer[]>([]);
  const offerEnded = useCallback(
    (offer: SpotOffer) =>
      setEndedOffers((all) => (all.some((o) => o.id === offer.id) ? all : [...all, offer])),
    [],
  );

  /** "Take the spot": the first to take it gets it, and lands in the game's chat (COURTAL-164). */
  async function takeSpot(game: GameDetail, offer: SpotOffer) {
    if (busy) return;
    setBusy(true);
    try {
      const api = browserApi();
      const { data, error } = await api.POST("/api/v1/games/{gameId}/spot-offers/{offerId}/take", {
        params: { path: { gameId: game.id, offerId: offer.id } },
        headers: await csrfHeaders(api),
      });
      if (data) {
        noteStatus(game.id, data.myStatus);
        replace(data);
        myGamesChanged();
        // Where the organiser accepts each player, taking it only asks (COURTAL-424): the sheet says so.
        if (data.myStatus === "requested") return;
        showToast(t.tookSpot);
        openChat(game.id);
        return;
      }
      const type = (error as Problem | undefined)?.type ?? "";
      if (type.endsWith("/offer-expired")) {
        offerEnded(offer);
        showToast(t.offerExpired);
      } else {
        // Someone was faster, or the offer is no longer there.
        setLostOffers((all) => [...all, offer.id]);
        showToast(
          type.endsWith("/offer-taken")
            ? t.offerTaken
            : type.endsWith("/game-cancelled")
              ? t.gameCancelled
              : t.takeFailed,
        );
      }
      await reload();
    } catch {
      showToast(t.takeFailed);
    } finally {
      setBusy(false);
    }
  }

  /** "I'm in" or "Not this week" for a game of your group (COURTAL-162). */
  async function answerSignUp(game: GameDetail, yes: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      const api = browserApi();
      const params = { path: { gameId: game.id } };
      const headers = await csrfHeaders(api);
      const { data, error } = yes
        ? await api.POST("/api/v1/games/{gameId}/sign-up", {
            params,
            body: { positionId: game.positionsEnabled ? picked : null },
            headers,
          })
        : await api.POST("/api/v1/games/{gameId}/not-this-week", { params, headers });
      if (data) {
        replace(data);
        noteStatus(game.id, data.myStatus);
        myGamesChanged();
      } else {
        const type = (error as Problem | undefined)?.type ?? "";
        showToast(type.endsWith("/sign-up-not-open") ? t.signUpNotOpen : t.signUpFailed);
        await reload();
      }
    } catch {
      showToast(t.signUpFailed);
    } finally {
      setBusy(false);
    }
  }

  /** Confirms the spot a repeating game kept for you from last time (decision D8). */
  async function confirmSpot(game: GameDetail) {
    if (busy) return;
    setBusy(true);
    try {
      const api = browserApi();
      const { data, error } = await api.POST("/api/v1/games/{gameId}/my-spot/confirm", {
        params: { path: { gameId: game.id } },
        headers: await csrfHeaders(api),
      });
      if (data) {
        replace(data);
        noteStatus(game.id, data.myStatus);
        myGamesChanged();
        showToast(t.confirmed);
      } else {
        // Cancelled, over, or the spot is gone: say which, and show how things are.
        const message = problemMessage((error as Problem | undefined)?.type, t.confirmFailed, t);
        showToast(message ?? t.confirmFailed);
        if ((await reload()).kind === "gone") closeGame(game.id);
      }
    } catch {
      showToast(t.confirmFailed);
    } finally {
      setBusy(false);
    }
  }

  function openPlayer(row: PlayerRow, game: GameDetail) {
    if (row.opens === "you") {
      // To your Profile tab, with the sheets closed: they must not stay open over it.
      closeSheetsThen(() => router.push("/profile"));
      return;
    }
    if (row.opens !== "player" || !row.userId) return;
    const player = game.players.find((p) => p.userId === row.userId);
    if (player) rememberPlayer(game.sportId, player);
    openSheet(`${PLAYER_SHEET}:${row.userId}:${game.sportId}`);
  }

  function reportNotes(game: GameDetail) {
    const param = reportParam({ kind: "notes", gameId: game.id });
    rememberReported(param, { name: game.organiser.firstName, text: game.notes ?? undefined });
    openSheet(`${REPORT_SHEET}:${param}`);
  }

  function openPerson(userId: string | null, opens: OrganiserPlayerRow["opens"], game: GameDetail) {
    if (opens === "you") {
      closeSheetsThen(() => router.push("/profile"));
      return;
    }
    if (opens !== "player" || !userId) return;
    const person = personOf(game, userId);
    if (person) rememberPlayer(game.sportId, person);
    openSheet(`${PLAYER_SHEET}:${userId}:${game.sportId}`);
  }

  const game = detail ?? undefined;
  const calendar = game ? calendarUrl(game) : null;
  // A spot offered to you that you can still take: "Take the spot" is the one action, above the game.
  const { offers, offering } = game
    ? spotOffers(game, mine, lostOffers, endedOffers)
    : { offers: [], offering: false };
  const keepsFooter = !offering || game?.myStatus === "reserve" || game?.myStatus === "signed_up";
  const footer =
    !game || !keepsFooter ? undefined : mine ? (
      <OrganiserFooter game={game} />
    ) : (
      <>
        {/* "Get told when you are accepted?", right above "Waiting for ..." so it shows without scrolling */}
        {game.myStatus === "requested" ? <PushAsk moment="asked" gameId={game.id} space="below" /> : null}
        {(canStillJoin(game) || takesWaiting(game) || offering) && game.startsAt && game.endsAt ? (
          <SameTime
            day={bucharestDate(game.startsAt)}
            time={bucharestTime(game.startsAt)}
            lengthMinutes={(Date.parse(game.endsAt) - Date.parse(game.startsAt)) / 60_000}
            exceptGameId={game.id}
          />
        ) : null}
        {game.signUp && game.status === "scheduled" && game.myStatus !== "requested" ? (
          <SignUpFooter
            game={{ ...game, signUp: game.signUp }}
            picked={picked}
            busy={busy}
            reference={reference}
            onSignUp={() => void answerSignUp(game, true)}
            onNotThisWeek={() => void answerSignUp(game, false)}
            onLeave={() => askLeave(game)}
            chat={
              <Button variant="fresh" fullWidth className={styles.chat} onClick={() => openChat(game.id)}>
                <ChatIcon />
                {t.groupChat}
              </Button>
            }
          />
        ) : (
          <Footer
            game={game}
            picked={picked}
            busy={busy}
            offering={offering}
            reference={reference}
            onAsk={() => ask(game)}
            onCancel={() => giveUpSpot(game, "cancel")}
            onLeave={() => askLeave(game)}
            onConfirm={() => confirmSpot(game)}
          />
        )}
      </>
    );

  return (
    <Sheet
      name={GAME_SHEET}
      title={game ? game.title : t.title}
      hideTitle
      closeLabel={messages.sheet.close}
      height={90}
      footer={footer}
    >
      {detail === null && gone ? <p className={styles.failed}>{t.gone}</p> : null}
      {detail === null && !gone ? (
        <LoadFailed className={styles.failed} text={t.failed} onRetry={() => void reload()} />
      ) : null}
      {game ? (
        <>
          {offers.map((offer) => (
            <SpotOfferCard
              key={offer.id}
              game={game}
              offer={offer}
              expired={endedOffers.some((o) => o.id === offer.id)}
              busy={busy}
              reference={reference}
              onTake={() => void takeSpot(game, offer)}
              onExpired={offerEnded}
            />
          ))}
          <div className={styles.hero}>
            <Image
              src={SPORT_IMAGES[sportImage(game.sportId)]}
              alt=""
              className={styles.heroImage}
              sizes="(min-width: 1024px) 420px, 100vw"
              priority
            />
            <div className={styles.heroShade} />
            {mine ? (
              <span className={styles.heroMine}>{t.organisedByYou}</span>
            ) : today && game.startsAt ? (
              <span className={styles.heroDate}>{heroDate(game, t, language, today)}</span>
            ) : null}
            <div className={styles.heroText}>
              <p className={styles.heroTitle} aria-hidden="true">
                {game.title}
              </p>
              <p className={styles.heroVenue}>{game.venue.name || messages.gameCard.noCourt}</p>
            </div>
          </div>

          <div>
            <dl className={styles.info}>
              {today
                ? (mine
                    ? organiserInfo(game, reference, t, language, today, repeat)
                    : infoGrid(game, reference, t, language, today)
                  ).map((item) => (
                    <div key={item.key} className={styles.infoBox}>
                      <dt className={styles.infoLabel}>{item.label}</dt>
                      <dd className={styles.infoValue}>{item.value}</dd>
                    </div>
                  ))
                : null}
            </dl>
            {game.venue.name ? (
              <a
                className={styles.maps}
                href={mapsUrl(game.venue.name)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <PinIcon />
                {t.maps}
              </a>
            ) : null}
            {calendar ? (
              <a className={styles.maps} href={calendar} download>
                <CalendarIcon />
                {t.addToCalendar}
              </a>
            ) : null}
            {game.courtBooking && game.status === "scheduled" ? (
              <CourtLine game={game} court={game.courtBooking} />
            ) : null}
            {game.courtCancelled ? (
              <p className={styles.courtMoved}>{mine ? t.courtCancelledYours : t.courtCancelled}</p>
            ) : null}
            {/* The organiser's own words (COURTAL-214): plain text with its lines, never links. */}
            {game.notes ? (
              <section className={styles.notes} aria-labelledby={`notes-${game.id}`}>
                <div className={styles.notesHead}>
                  <h3 id={`notes-${game.id}`} className={styles.sectionTitle}>
                    {t.notes}
                  </h3>
                  {mine ? null : (
                    <button
                      type="button"
                      className={styles.notesReport}
                      aria-label={messages.safety.reportNotes}
                      onClick={() => reportNotes(game)}
                    >
                      {messages.safety.report}
                    </button>
                  )}
                </div>
                <p className={styles.notesText}>{game.notes}</p>
              </section>
            ) : null}

            {!game.startsAt && game.status === "scheduled" ? (
              <PlayersTimes game={game} mine={mine} reference={reference} />
            ) : null}

            {mine ? (
              <OrganiserBody
                game={game}
                own={own.game}
                onSeries={own.setSeries}
                onSeriesFailed={own.reload}
                onListChanged={() => void reload()}
                reference={reference}
                actions={organiser}
                onOpenPerson={(userId, opens) => openPerson(userId, opens, game)}
              />
            ) : null}

            {!mine && !offering && showsPicker(game, t) ? (
              <RadioGroup
                className={styles.picker}
                legend={<span className={styles.sectionTitle}>{t.pickPosition}</span>}
                name={`position-${game.id}`}
                options={pickablePositions(game, reference).map((p) => ({
                  value: p.positionId,
                  label: p.label,
                  detail:
                    p.open <= 0 && !game.groupId ? messages.invite.full : openCount(p.open, t, language),
                }))}
                value={picked}
                onChange={(positionId) => setPicks((all) => ({ ...all, [game.id]: positionId }))}
              />
            ) : null}

            {mine ? null : (
              <>
                <h3 className={styles.orgLine}>
                  {format(t.organisedBy, { name: game.organiser.firstName })}
                </h3>
                <ul className={styles.players} aria-label={t.players}>
                  {playerRows(game, myId, reference, t, language).map((row) => (
                    <li key={row.key}>
                      <PlayerRowView row={row} onOpen={() => openPlayer(row, game)} />
                    </li>
                  ))}
                </ul>
                {/* What you owe the organiser, once they sent payment requests (COURTAL-94). */}
                <MyPaymentBlock game={game} onTop={onTop} />
              </>
            )}
          </div>

          <ConfirmDialog
            open={confirmLeave}
            title={t.leaveTitle}
            body={
              // After a group's late time, leaving counts as a late cancellation (COURTAL-162).
              leaveLate
                ? `${format(t.leaveBody, { name: game.organiser.firstName })} ${t.lateWarning}`
                : format(t.leaveBody, { name: game.organiser.firstName })
            }
            cancelLabel={t.stay}
            confirmLabel={t.leave}
            onCancel={() => setConfirmLeave(false)}
            onConfirm={() => {
              setConfirmLeave(false);
              void giveUpSpot(game, "leave");
            }}
          >
            {confirmLeave ? <PaidBeforeLeaving game={game} /> : null}
          </ConfirmDialog>
        </>
      ) : null}
    </Sheet>
  );
}

/**
 * The bottom of the sheet: Ask to join, the request waiting with Cancel, You're in with Leave and Group
 * chat, or a spot kept from last time with Leave and Confirm your spot.
 */
function Footer({
  game,
  picked,
  busy,
  offering,
  reference,
  onAsk,
  onCancel,
  onLeave,
  onConfirm,
}: {
  game: GameDetail;
  picked: string | null;
  busy: boolean;
  /** A spot is offered to you right above: the note about waiting would repeat it. */
  offering: boolean;
  reference: GameSheetReference;
  onAsk: () => void;
  onCancel: () => void;
  onLeave: () => void;
  onConfirm: () => void;
}) {
  const messages = useMessages();
  const t = messages.gameSheet;

  // A game that was cancelled or is over has nothing left to cancel, leave or ask for.
  if (game.status !== "scheduled") return <p className={styles.closed}>{closedNote(game, t)}</p>;

  if (game.myStatus === "requested") {
    return (
      <div className={styles.pending} aria-live="polite">
        <span className={styles.pendingText}>
          {format(game.spotsOpen > 0 ? t.waiting : t.waitingFull, { name: game.organiser.firstName })}
        </span>
        <button
          type="button"
          className={styles.rowButton}
          aria-label={t.cancelLabel}
          disabled={busy}
          onClick={onCancel}
        >
          {t.cancel}
        </button>
      </div>
    );
  }

  // On the waiting list of a full game (COURTAL-424); a group's game has its own words (SignUpFooter).
  if (game.myStatus === "reserve") {
    return (
      <div className={styles.pending} aria-live="polite">
        <span className={styles.pendingText}>
          {offering ? t.waitingStill : format(t.waitingPlace, { n: game.myReservePlace ?? 1 })}
          {offering ? null : <span className={styles.signUpLine}>{t.waitingNote}</span>}
        </span>
        <button type="button" className={styles.rowButton} disabled={busy} onClick={onCancel}>
          {t.stopWaiting}
        </button>
      </div>
    );
  }

  // A repeating game kept your spot from last time (decision D8): confirm it for this game, or leave,
  // which is how you say no and frees the spot.
  if (game.myStatus === "to_confirm") {
    return (
      <>
        <div className={styles.pending} aria-live="polite">
          <span className={styles.pendingText}>{t.toConfirm}</span>
          <button
            type="button"
            className={styles.rowButton}
            aria-label={t.leaveLabel}
            disabled={busy}
            onClick={onLeave}
          >
            {t.leave}
          </button>
        </div>
        <Button
          fullWidth
          className={styles.confirm}
          disabled={busy}
          aria-busy={busy || undefined}
          onClick={onConfirm}
        >
          {t.confirmSpot}
        </Button>
      </>
    );
  }

  if (game.myStatus === "accepted") {
    return (
      <>
        <div className={styles.in} aria-live="polite">
          <span className={styles.inText}>
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="m5 12.5 4.5 4.5L19 7.5"
                fill="none"
                stroke="var(--color-green)"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {t.in}
          </span>
          <button
            type="button"
            className={`${styles.rowButton} ${styles.rowButtonDark}`}
            aria-label={t.leaveLabel}
            disabled={busy}
            onClick={onLeave}
          >
            {t.leave}
          </button>
        </div>
        <Button variant="fresh" fullWidth className={styles.chat} onClick={() => openChat(game.id)}>
          <ChatIcon />
          {t.groupChat}
        </Button>
      </>
    );
  }

  // Cancelled, over, full or without a time: it says why, instead of a button that cannot work.
  const closed = closedNote(game, t);
  const wait = waits(game, picked);
  if (closed && !wait) return <p className={styles.closed}>{closed}</p>;

  const { label, ready } = askLabel(game, picked, reference, t);
  return (
    <>
      {closed ? <p className={styles.closed}>{closed}</p> : null}
      <Button fullWidth disabled={!ready || busy} aria-busy={busy || undefined} onClick={onAsk}>
        {label}
      </Button>
    </>
  );
}

function PlayerRowView({ row, onOpen }: { row: PlayerRow; onOpen: () => void }) {
  const content = (
    <>
      <Avatar name={row.initial} photo={row.photo} tone={row.tone} />
      <span className={styles.playerText}>
        <span className={styles.playerName}>{row.name}</span>
        {row.sub ? <span className={styles.playerSub}>{row.sub}</span> : null}
      </span>
      {row.position ? <span className={styles.playerPosition}>{row.position}</span> : null}
    </>
  );
  if (row.opens === "none") return <div className={styles.player}>{content}</div>;
  return (
    <button type="button" className={styles.player} onClick={onOpen}>
      {content}
      <svg className={styles.chevron} width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="m9 6 6 6-6 6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

/** The court booked for the game (COURTAL-277). The organiser opens the booking from here. */
function CourtLine({ game, court }: { game: GameDetail; court: NonNullable<GameDetail["courtBooking"]> }) {
  const t = useMessages().gameSheet;
  const language = useLanguage();
  const moved = courtMoved(game, court);
  const when = `${longDate(bucharestDate(court.startsAt), language)}, ${span(court)}`;
  const text = format(t.courtBooked, { court: court.courtName });
  return (
    <>
      {court.bookingId ? (
        <button
          type="button"
          className={styles.maps}
          onClick={() => openSheet(`${BOOKING_SHEET}:${court.bookingId}`)}
        >
          <CourtIcon />
          {text}
        </button>
      ) : (
        <p className={`${styles.maps} ${styles.courtLine}`}>
          <CourtIcon />
          {text}
        </p>
      )}
      {moved ? (
        <p className={styles.courtMoved}>
          {format(court.bookingId ? t.courtMovedYours : t.courtMoved, { when })}
        </p>
      ) : null}
    </>
  );
}

function CourtIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="m5 12.5 4.5 4.5L19 7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle cx="12" cy="9.5" r="2.5" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 4c4.7 0 8.5 3.1 8.5 7s-3.8 7-8.5 7c-1 0-2-.1-2.9-.4L4.5 19.5l1.2-3.6C4.3 14.6 3.5 12.9 3.5 11c0-3.9 3.8-7 8.5-7z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * A game without a time: when its players can play, the time that suits most of them first (COURTAL-382). The
 * organiser picks the hour from it, by editing the game.
 */
function PlayersTimes({
  game,
  mine,
  reference,
}: {
  game: GameDetail;
  mine: boolean;
  reference: GameSheetReference;
}) {
  const t = useMessages().gameSheet;
  const language = useLanguage();
  const times = game.playersTimes ?? [];
  if (!times.length && !mine) return null;
  return (
    <section aria-labelledby={`times-${game.id}`}>
      <h3 id={`times-${game.id}`} className={styles.orgLine}>
        {t.whenTheyCan}
      </h3>
      {times.length ? (
        <ul className={`${styles.players} ${styles.times}`} aria-labelledby={`times-${game.id}`}>
          {times.map((time) => (
            <li key={`${time.day} ${time.timeWindowId}`}>
              <span className={styles.playerText}>
                <span className={styles.playerName}>{timeLabel(time, reference, language)}</span>
                <span className={styles.playerSub}>{time.firstNames.join(", ")}</span>
              </span>
              <span className={styles.timeCount}>
                {format(t.canOf, { n: time.firstNames.length, total: game.playersWithTimes ?? 0 })}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {mine ? <p className={styles.timesNote}>{times.length ? t.pickTheHour : t.nobodyPicked}</p> : null}
    </section>
  );
}
