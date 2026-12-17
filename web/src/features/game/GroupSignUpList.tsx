"use client";

import { useCallback, useEffect, useState } from "react";

import { Avatar } from "@/components/cards";
import { showToast } from "@/components/chrome";
import { Button } from "@/components/controls";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { browserApi, csrfHeaders } from "@/lib/api/browser";
import {
  freeSpots,
  nobodySignedUp,
  reasonText,
  type SignUpEntry,
  type SignUpList,
} from "@/features/groups/sign-up-list";

import { whenAt, type GameDetail } from "./detail";
import type { GameSheetReference } from "./reference";
import styles from "./game.module.css";

type Person = { membershipId: string; firstName: string; initial: string };

/**
 * The organiser's list for a game of their group (COURTAL-163, F2 and F4): "Playing" and "Reserves" in order,
 * each with the reason for the place, then who has not signed up and who said "Not this week", folded away.
 * Every row can be moved by hand; a free spot after the close has "Find a replacement", and a running one
 * says which wave it is in and when the next one starts. Before the close the list says it is provisional.
 */
export function GroupSignUpList({
  game,
  reference,
  onChanged,
}: {
  game: GameDetail;
  reference: GameSheetReference;
  /** The game sheet shows the new count of players after a move. */
  onChanged: () => void;
}) {
  const t = useMessages().signUpList;
  const sheetTexts = useMessages().gameSheet;
  const groupTexts = useMessages().groups;
  const language = useLanguage();
  const [loaded, setLoaded] = useState<{ id: string; list: SignUpList | null }>();
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    (isCurrent: () => boolean = () => true) =>
      browserApi()
        .GET("/api/v1/games/{gameId}/sign-ups", { params: { path: { gameId: game.id } } })
        .then(({ data }) => isCurrent() && setLoaded({ id: game.id, list: data ?? null }))
        .catch(() => isCurrent() && setLoaded({ id: game.id, list: null })),
    [game.id],
  );

  useEffect(() => {
    let current = true;
    load(() => current);
    return () => {
      current = false;
    };
  }, [load]);

  // The empty state shares the group's link.
  useEffect(() => {
    if (!game.groupId) return;
    let current = true;
    browserApi()
      .GET("/api/v1/groups/{groupId}", { params: { path: { groupId: game.groupId } } })
      .then(({ data }) => current && setInviteLink(data?.inviteLink ?? null))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [game.groupId]);

  const list = loaded && loaded.id === game.id ? loaded.list : undefined;
  if (list === undefined) return null;
  if (list === null) return <p className={styles.failed}>{t.listFailed}</p>;

  async function move(person: Person, to: "playing" | "reserves") {
    if (busy) return;
    setBusy(true);
    try {
      const api = browserApi();
      const { data, response } = await api.POST("/api/v1/games/{gameId}/sign-ups/{membershipId}/move", {
        params: { path: { gameId: game.id, membershipId: person.membershipId } },
        body: { to },
        headers: await csrfHeaders(api),
      });
      if (data) {
        setLoaded({ id: game.id, list: data });
        showToast(format(t.moved, { name: person.firstName }));
        onChanged();
      } else {
        showToast(response.status === 409 ? t.full : format(t.moveFailed, { name: person.firstName }));
      }
    } catch {
      showToast(format(t.moveFailed, { name: person.firstName }));
    } finally {
      setBusy(false);
    }
  }

  async function replace(positionId: string | null) {
    if (busy) return;
    setBusy(true);
    try {
      const api = browserApi();
      const { data } = await api.POST("/api/v1/games/{gameId}/replacements", {
        params: { path: { gameId: game.id } },
        body: { positionId },
        headers: await csrfHeaders(api),
      });
      if (data) {
        setLoaded({ id: game.id, list: data });
        showToast(t.replacementStarted);
      } else {
        showToast(t.replacementFailed);
        void load();
      }
    } catch {
      showToast(t.replacementFailed);
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    if (!inviteLink) return;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ url: inviteLink });
        return;
      } catch {
        // Copied instead.
      }
    }
    try {
      await navigator.clipboard.writeText(inviteLink);
      showToast(groupTexts.copied);
    } catch {
      // Nothing more to do.
    }
  }

  const positionName = (positionId: string | null) =>
    positionId ? (reference.positions[positionId]?.label ?? positionId) : "";
  const row = (entry: SignUpEntry, to: "playing" | "reserves", numbered: boolean) => {
    const reason = reasonText(entry, list, t);
    const line = [entry.positionId ? positionName(entry.positionId) : "", reason].filter(Boolean).join(", ");
    return (
      <li key={entry.membershipId} className={styles.memberRow}>
        <div className={`${styles.player} ${styles.memberOpen}`}>
          <Avatar name={entry.initial} tone={entry.reason === "organiser" ? "organiser" : "player"} />
          <span className={styles.playerText}>
            <span className={styles.playerName}>
              {numbered ? `${entry.place}. ${entry.firstName}` : entry.firstName}
            </span>
            {line ? <span className={styles.playerSub}>{line}</span> : null}
          </span>
        </div>
        {entry.reason === "organiser" ? null : (
          <button
            type="button"
            className={styles.memberButton}
            aria-label={format(to === "reserves" ? t.toReservesLabel : t.toPlayingLabel, {
              name: entry.firstName,
            })}
            disabled={busy}
            onClick={() => void move(entry, to)}
          >
            {to === "reserves" ? t.toReserves : t.toPlaying}
          </button>
        )}
      </li>
    );
  };

  const people = (all: { membershipId: string; firstName: string; initial: string; line?: string }[]) => (
    <ul className={styles.players}>
      {all.map((person) => (
        <li key={person.membershipId} className={styles.memberRow}>
          <div className={`${styles.player} ${styles.memberOpen}`}>
            <Avatar name={person.initial} />
            <span className={styles.playerText}>
              <span className={styles.playerName}>{person.firstName}</span>
              {person.line ? <span className={styles.playerSub}>{person.line}</span> : null}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );

  const declined = [
    ...list.left.map((p) => ({ ...p, line: p.lateCancel ? t.leftLate : t.leftLine })),
    ...list.notThisWeek,
  ];
  const spots = freeSpots(list);

  return (
    <>
      {list.state === "not_open" ? (
        <p className={styles.listNote}>
          {format(t.notOpenYet, { when: whenAt(list.opensAt, sheetTexts, language) })}
        </p>
      ) : list.state === "open" ? (
        <p className={styles.listNote}>
          {format(t.provisional, { when: whenAt(list.closesAt, sheetTexts, language) })}
        </p>
      ) : null}

      {nobodySignedUp(list) && list.state !== "decided" ? (
        <div className={styles.listEmpty}>
          <p className={styles.listNote}>{t.nobodyYet}</p>
          {inviteLink ? (
            <Button variant="white" size="medium" fullWidth onClick={() => void share()}>
              {t.shareGroupLink}
            </Button>
          ) : null}
        </div>
      ) : null}

      <h3 className={styles.orgLine}>{t.playingTitle}</h3>
      <ul className={styles.players} aria-label={t.playingTitle}>
        {list.playing.map((entry) => row(entry, "reserves", false))}
      </ul>

      {spots.length || list.replacements.length ? (
        <div className={styles.replacements} aria-live="polite">
          {list.replacements.map((r) => (
            <p key={r.offerId} className={styles.replacementLine}>
              {r.status === "no_taker" ? t.noTaker : format(t.searching, { wave: r.wave })}
              {r.positionId ? `, ${positionName(r.positionId)}` : ""}
              {r.status === "running" ? (
                <span className={styles.playerSub}>
                  {r.nextWaveAt
                    ? format(t.nextWave, { when: whenAt(r.nextWaveAt, sheetTexts, language) })
                    : t.lastWave}
                </span>
              ) : null}
            </p>
          ))}
          {spots.map((spot) => (
            <Button
              key={spot.positionId ?? "any"}
              variant="white"
              size="medium"
              fullWidth
              disabled={busy}
              onClick={() => void replace(spot.positionId)}
            >
              {spot.positionId
                ? format(t.findReplacementFor, {
                    position: reference.positions[spot.positionId]?.inSentence ?? spot.positionId,
                  })
                : t.findReplacement}
            </Button>
          ))}
        </div>
      ) : null}

      {list.reserves.length ? (
        <>
          <h3 className={styles.orgLine}>{t.reservesTitle}</h3>
          <ul className={styles.players} aria-label={t.reservesTitle}>
            {list.reserves.map((entry) => row(entry, "playing", true))}
          </ul>
        </>
      ) : null}

      {list.notAnswered.length ? (
        <details className={styles.folded}>
          <summary className={styles.foldedTitle}>
            {format(t.notAnswered, { n: list.notAnswered.length })}
          </summary>
          {people(list.notAnswered)}
        </details>
      ) : null}
      {declined.length ? (
        <details className={styles.folded}>
          <summary className={styles.foldedTitle}>
            {format(t.notThisWeekTitle, { n: declined.length })}
          </summary>
          {people(declined)}
        </details>
      ) : null}
    </>
  );
}
