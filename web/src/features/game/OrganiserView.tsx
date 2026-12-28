"use client";

import { useId, useState } from "react";

import { Avatar } from "@/components/cards";
import { ConfirmDialog, showToast } from "@/components/chrome";
import { Button, CheckboxRow } from "@/components/controls";
import { openSheet } from "@/components/sheet";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { browserApi, csrfHeaders } from "@/lib/api/browser";
import { dateInText } from "@/lib/dates";
import { useNow } from "@/lib/use-now";

import { canChange, refusalOf, refusalText } from "../booking/booking";
import { bookingsChanged, useBooking } from "../booking/use-bookings";
import { openChat } from "../chat/open-chat";
import { EDIT_SHEET } from "../organise/edit";
import { SHARE_SHEET } from "../share/ShareSheet";

import { CostSplitBlock, MoneyToGiveBack, PaidBeforeCancelling, PaidBeforeRemoving } from "./CostSplit";
import { GroupSignUpList } from "./GroupSignUpList";
import { closedNote, hasStarted, type GameDetail } from "./detail";
import { myGamesChanged } from "./my-games";
import {
  doneText,
  memberProblem,
  organiserPlayerRows,
  requestRows,
  visibilityLabel,
  type MemberAction,
  type OrganiserPlayerRow,
} from "./organiser";
import type { GameSheetReference } from "./reference";
import {
  SERIES_STATUS,
  liveSeries,
  seriesActions,
  seriesDone,
  seriesLine,
  seriesNote,
  unconfirmed,
  type Game,
  type Series,
} from "./series";
import type { Answer } from "./use-game-detail";
import styles from "./game.module.css";

type Problem = { type?: string };

/** Someone the organiser acts on: a request or a player. */
type Member = { membershipId: string; name: string };

export type OrganiserActions = {
  /** True while an accept, decline, remove or cancel is on its way. */
  busy: boolean;
  act: (action: MemberAction, member: Member) => Promise<void>;
  /**
   * `cancelCourt`: the court booked for it is cancelled too, or else the booking stays the organiser's. `endSeries`: no
   * more games of its series are added, or else the series goes on.
   */
  cancelGame: (cancelCourt: boolean, endSeries: boolean) => Promise<void>;
  /** "Play anyway" when the list closed below the group's minimum (COURTAL-193). */
  playAnyway: () => Promise<void>;
};

/** Whether they have a spot: accepted from another device, for example. */
const isIn = (game: GameDetail, member: Member) =>
  game.players.some((player) => player.membershipId === member.membershipId);

/**
 * What the organiser can do to their game: accept or decline a request, remove a player, cancel the game.
 * Each one says what happened and puts the game's new state on the sheet.
 */
export function useOrganiserActions(
  game: GameDetail | undefined,
  {
    reload,
    replace,
    onCancelled,
  }: {
    reload: () => Promise<Answer>;
    replace: (detail: GameDetail) => void;
    onCancelled: (gameId: string) => void;
  },
): OrganiserActions {
  const { gameSheet: t, booking } = useMessages();
  const [busy, setBusy] = useState(false);

  async function act(action: MemberAction, member: Member) {
    if (!game || busy) return;
    setBusy(true);
    try {
      const api = browserApi();
      const { data, error } = await api.POST("/api/v1/games/{gameId}/members/{membershipId}/{action}", {
        params: { path: { gameId: game.id, membershipId: member.membershipId, action } },
        headers: await csrfHeaders(api),
      });
      if (data) {
        replace(data);
        showToast(doneText(action, member.name, t));
        myGamesChanged();
      } else {
        const message = memberProblem((error as Problem | undefined)?.type, member.name, t);
        if (message) showToast(message);
        // Show how things are now: the request may be gone, or the position full.
        const now = await reload();
        if (!message && action === "accept" && now.kind === "loaded" && !isIn(now.detail, member)) {
          showToast(format(t.requestGone, { name: member.name }));
        }
      }
    } catch {
      showToast(t.memberFailed);
    } finally {
      setBusy(false);
    }
  }

  async function cancelGame(cancelCourt: boolean, endSeries: boolean) {
    if (!game || busy) return;
    setBusy(true);
    try {
      const api = browserApi();
      const { data, error } = await api.POST("/api/v1/games/{gameId}/cancel", {
        params: {
          path: { gameId: game.id },
          query: { ...(cancelCourt ? { cancelCourt } : {}), ...(endSeries ? { endSeries } : {}) },
        },
        headers: await csrfHeaders(api),
      });
      if (data) {
        showToast(endSeries ? t.cancelledWithSeries : t.cancelled);
        myGamesChanged();
        if (game.courtBooking) bookingsChanged();
        onCancelled(game.id);
      } else {
        const refusal = cancelCourt ? refusalOf(error) : "";
        showToast(refusal ? refusalText(refusal, booking) : t.cancelGameFailed);
        if (refusal) bookingsChanged();
        await reload();
      }
    } catch {
      showToast(t.cancelGameFailed);
    } finally {
      setBusy(false);
    }
  }

  async function playAnyway() {
    if (!game || busy) return;
    setBusy(true);
    try {
      const api = browserApi();
      const { data } = await api.POST("/api/v1/games/{gameId}/play-anyway", {
        params: { path: { gameId: game.id } },
        headers: await csrfHeaders(api),
      });
      if (data) {
        replace(data);
        showToast(t.playingAnyway);
      } else {
        showToast(t.playAnywayFailed);
        await reload();
      }
    } catch {
      showToast(t.playAnywayFailed);
    } finally {
      setBusy(false);
    }
  }

  return { busy, act, cancelGame, playAnyway };
}

/**
 * The organiser's part of the game sheet, under the info boxes (screenshot 16-organiser): Group chat with
 * the "Private" or "Open to everyone" label, the requests with Decline and Accept, the players with Remove,
 * Split the cost (COURTAL-94) and Cancel game. A repeating game also has its series, with Pause, Resume and End series (COURTAL-92).
 */
export function OrganiserBody({
  game,
  own,
  reference,
  actions,
  onOpenPerson,
  onSeries,
  onSeriesFailed,
  onListChanged,
}: {
  game: GameDetail;
  /** A game of a group: a move on the list changed who plays (COURTAL-163). */
  onListChanged?: () => void;
  /** The same game as the organiser's API gives it, once loaded: it has the series and who confirmed. */
  own: Game | undefined;
  reference: GameSheetReference;
  actions: OrganiserActions;
  /** The series after a change. */
  onSeries: (series: Series) => void;
  /** A change the backend refused: the series may no longer be as the sheet shows it. */
  onSeriesFailed: () => void;
  /** Opens a requester's or a player's profile; the organiser's own row opens the Profile tab. */
  onOpenPerson: (userId: string | null, opens: OrganiserPlayerRow["opens"]) => void;
}) {
  const t = useMessages().gameSheet;
  const language = useLanguage();
  const [removing, setRemoving] = useState<OrganiserPlayerRow | null>(null);
  const [cancelling, setCancelling] = useState(false);
  // The court booked for the game: cancelled with it unless the organiser keeps it, or it is too late to.
  const [keepCourt, setKeepCourt] = useState(false);
  /** Not only this game: the later ones of its series are not added either (COURTAL-395). */
  const [endSeries, setEndSeries] = useState(false);
  const court = useBooking((cancelling && game.courtBooking?.bookingId) || undefined);
  const now = useNow();
  const lateForCourt = !!court && !!now && !canChange(court, now);

  // A game that was cancelled or is over can only be read.
  const active = game.status === "scheduled";
  // Once it has started, no request can be answered any more.
  const requests = active && !hasStarted(game, now) ? requestRows(game, reference, t, language) : [];
  const players = organiserPlayerRows(game, reference, t, unconfirmed(own));
  const series = liveSeries(own);

  return (
    <>
      <div className={styles.chatRow}>
        <Button
          variant="fresh"
          size="medium"
          className={styles.organiserChat}
          onClick={() => openChat(game.id)}
        >
          <ChatIcon />
          {t.groupChat}
        </Button>
        <span className={styles.visibility}>{visibilityLabel(game, t)}</span>
      </div>

      {/* The list closed below the group's minimum (COURTAL-193): the organiser answers here. */}
      {active && game.signUp?.belowMinimum === "waiting" ? (
        <section className={styles.belowMinimum} aria-labelledby={`below-${game.id}`}>
          <h3 id={`below-${game.id}`} className={styles.offerTitle}>
            {t.belowMinimumTitle}
          </h3>
          <p className={styles.offerLine}>{t.belowMinimumLine}</p>
          <div className={styles.belowMinimumButtons}>
            <Button variant="white" size="medium" disabled={actions.busy} onClick={() => setCancelling(true)}>
              {t.cancelTheGame}
            </Button>
            <Button size="medium" disabled={actions.busy} onClick={() => void actions.playAnyway()}>
              {t.playAnyway}
            </Button>
          </div>
        </section>
      ) : null}

      {requests.length ? (
        <>
          <h3 className={styles.orgLine}>{t.wantToJoin}</h3>
          <ul className={styles.players} aria-label={t.wantToJoin}>
            {requests.map((row) => (
              <li key={row.membershipId} className={styles.memberRow}>
                <Person
                  name={row.name}
                  initial={row.initial}
                  photo={row.photo}
                  sub={row.sub}
                  lines={row.lines}
                  tone="player"
                  onOpen={row.userId ? () => onOpenPerson(row.userId, "player") : undefined}
                />
                <span className={styles.answers}>
                  <button
                    type="button"
                    className={styles.memberButton}
                    aria-label={format(t.declineLabel, { name: row.name })}
                    disabled={actions.busy}
                    onClick={() => actions.act("decline", row)}
                  >
                    {t.decline}
                  </button>
                  {row.canAccept ? (
                    <button
                      type="button"
                      className={`${styles.memberButton} ${styles.memberAccept}`}
                      aria-label={format(t.acceptLabel, { name: row.name })}
                      disabled={actions.busy}
                      onClick={() => actions.act("accept", row)}
                    >
                      {t.accept}
                    </button>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {/* Who waits for a spot, in order (COURTAL-424). They are offered one that opens, by themselves. */}
      {active && game.waiting?.length ? (
        <>
          <h3 className={styles.orgLine}>{t.waitingTitle}</h3>
          <p className={styles.waitingNames}>{game.waiting.join(", ")}</p>
        </>
      ) : null}

      {game.groupId ? (
        // A game of a group: the organiser's list with Playing, Reserves and the rest (COURTAL-163).
        <GroupSignUpList game={game} reference={reference} onChanged={() => onListChanged?.()} />
      ) : (
        <>
          <h3 className={styles.orgLine}>{t.players}</h3>
          <ul className={styles.players} aria-label={t.players}>
            {players.map((row) => (
              <li key={row.key} className={styles.memberRow}>
                <Person
                  name={row.name}
                  initial={row.initial}
                  photo={row.photo}
                  sub={row.sub}
                  tone={row.tone}
                  onOpen={row.opens === "none" ? undefined : () => onOpenPerson(row.userId, row.opens)}
                />
                {active && row.canRemove ? (
                  <button
                    type="button"
                    className={styles.memberButton}
                    aria-label={format(t.removeLabel, { name: row.firstName })}
                    disabled={actions.busy}
                    onClick={() => setRemoving(row)}
                  >
                    {t.remove}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}

      {series ? <SeriesBlock series={series} onChanged={onSeries} onFailed={onSeriesFailed} /> : null}

      {/* Split the cost (COURTAL-94). A cancelled game has nothing to pay for, only money to give back. */}
      {game.status !== "cancelled" ? <CostSplitBlock game={game} /> : <MoneyToGiveBack game={game} />}

      {active ? (
        <button
          type="button"
          className={styles.cancelGame}
          disabled={actions.busy}
          onClick={() => {
            setEndSeries(false);
            setCancelling(true);
          }}
        >
          {t.cancelGame}
        </button>
      ) : null}

      <ConfirmDialog
        open={removing !== null}
        title={format(t.removeTitle, { name: removing?.firstName ?? "" })}
        body={format(t.removeBody, { name: removing?.firstName ?? "" })}
        cancelLabel={t.cancel}
        confirmLabel={t.remove}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          const row = removing;
          setRemoving(null);
          if (row?.membershipId) {
            void actions.act("remove", { membershipId: row.membershipId, name: row.firstName });
          }
        }}
      >
        {removing?.membershipId ? (
          <PaidBeforeRemoving game={game} membershipId={removing.membershipId} />
        ) : null}
      </ConfirmDialog>
      <ConfirmDialog
        open={cancelling}
        title={t.cancelTitle}
        body={[
          t.cancelBody,
          lateForCourt ? t.courtLate : "",
          series?.status === "active" && series.nextDay && !endSeries
            ? format(t.seriesGoesOn, { date: dateInText(series.nextDay, language) })
            : "",
        ]
          .filter(Boolean)
          .join(" ")}
        cancelLabel={t.keepIt}
        confirmLabel={t.cancelGame}
        onCancel={() => setCancelling(false)}
        onConfirm={() => {
          setCancelling(false);
          void actions.cancelGame(
            !!game.courtBooking?.bookingId && !lateForCourt && !keepCourt,
            !!series && endSeries,
          );
        }}
      >
        {cancelling ? <PaidBeforeCancelling game={game} /> : null}
        {game.courtBooking?.bookingId && !lateForCourt ? (
          <CheckboxRow
            label={t.cancelCourt}
            checked={!keepCourt}
            onChange={(event) => setKeepCourt(!event.target.checked)}
          />
        ) : null}
        {series ? (
          <CheckboxRow
            label={t.cancelSeries}
            checked={endSeries}
            onChange={(event) => setEndSeries(event.target.checked)}
          />
        ) : null}
      </ConfirmDialog>
    </>
  );
}

/**
 * The series of a repeating game: how it repeats and what comes next, with Pause or Resume, and End
 * series, which asks first. Each change goes to `PUT /api/v1/series/{id}` and says what happened. The
 * series outlives this game, so the block is there for a cancelled or past game too.
 */
function SeriesBlock({
  series,
  onChanged,
  onFailed,
}: {
  series: Series;
  onChanged: (series: Series) => void;
  onFailed: () => void;
}) {
  const t = useMessages().gameSheet;
  const language = useLanguage();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [ending, setEnding] = useState(false);
  const note = seriesNote(series, t, language);

  async function change(action: "pause" | "resume" | "end") {
    if (busy) return;
    setBusy(true);
    try {
      const api = browserApi();
      const { data } = await api.PUT("/api/v1/series/{seriesId}", {
        params: { path: { seriesId: series.id } },
        // Both fields go, as the API asks: the last day stays as it was.
        body: { status: SERIES_STATUS[action], endsOn: series.endsOn },
        headers: await csrfHeaders(api),
      });
      if (data) {
        onChanged(data);
        showToast(seriesDone(action, t));
        // The cards say "Every Wed" only while the series goes on.
        myGamesChanged();
      } else {
        showToast(t.seriesFailed);
        onFailed();
      }
    } catch {
      showToast(t.seriesFailed);
    } finally {
      setBusy(false);
    }
  }

  const label = { pause: t.pauseSeries, resume: t.resumeSeries, end: t.endSeries };
  return (
    <>
      <h3 id={id} className={styles.orgLine}>
        {t.series}
      </h3>
      <div className={styles.series} role="group" aria-labelledby={id}>
        <div className={styles.seriesText} aria-live="polite">
          <p className={styles.seriesLine}>{seriesLine(series, t, language)}</p>
          {note ? <p className={styles.seriesNote}>{note}</p> : null}
        </div>
        <div className={styles.seriesButtons}>
          {seriesActions(series).map((action) => (
            <button
              key={action}
              type="button"
              className={styles.memberButton}
              disabled={busy}
              onClick={() => (action === "end" ? setEnding(true) : void change(action))}
            >
              {label[action]}
            </button>
          ))}
        </div>
      </div>
      <ConfirmDialog
        open={ending}
        title={t.endSeriesTitle}
        body={t.endSeriesBody}
        cancelLabel={t.keepIt}
        confirmLabel={t.endSeries}
        onCancel={() => setEnding(false)}
        onConfirm={() => {
          setEnding(false);
          void change("end");
        }}
      />
    </>
  );
}

/** The bottom of the organiser's sheet: Share invite and Edit game, or why the game takes no more changes. */
export function OrganiserFooter({ game }: { game: GameDetail }) {
  const t = useMessages().gameSheet;
  const started = hasStarted(game, useNow());
  if (game.status !== "scheduled") return <p className={styles.closed}>{closedNote(game, t)}</p>;

  function edit() {
    openSheet(`${EDIT_SHEET}:${game.id}`);
  }

  return (
    <div className={styles.organiserFooter}>
      {started ? null : (
        <Button className={styles.footerButton} onClick={() => openSheet(`${SHARE_SHEET}:${game.id}`)}>
          {t.shareInvite}
        </Button>
      )}
      <Button variant="dark" className={styles.footerButton} onClick={edit}>
        {t.editGame}
      </Button>
    </div>
  );
}

/** A requester or a player: the avatar, the name and what they play. A button when it opens a profile. */
function Person({
  name,
  initial,
  photo,
  sub,
  lines = [],
  tone,
  onOpen,
}: {
  name: string;
  initial: string;
  photo: string | null;
  sub: string;
  /** More facts, each on its own line (COURTAL-194). */
  lines?: string[];
  tone: "player" | "organiser";
  onOpen?: () => void;
}) {
  const content = (
    <>
      <Avatar name={initial} photo={photo} tone={tone} />
      <span className={styles.playerText}>
        <span className={styles.playerName}>{name}</span>
        {sub ? <span className={styles.playerSub}>{sub}</span> : null}
        {lines.map((line) => (
          <span key={line} className={styles.playerSub}>
            {line}
          </span>
        ))}
      </span>
    </>
  );
  if (!onOpen) return <div className={`${styles.player} ${styles.memberOpen}`}>{content}</div>;
  return (
    <button type="button" className={`${styles.player} ${styles.memberOpen}`} onClick={onOpen}>
      {content}
    </button>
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
