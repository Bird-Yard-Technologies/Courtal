"use client";

import { Button } from "@/components/controls";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";

import { whenAt, type GameDetail } from "./detail";
import type { GameSheetReference } from "./reference";
import styles from "./game.module.css";

/** The reasons a player sees for their own lower place (the others are the organiser's only). */
const OWN_REASONS = ["cancelled_late_last_time", "no_subgroup", "signed_up_after_close"] as const;
type OwnReason = (typeof OWN_REASONS)[number];

/**
 * The bottom of a group game's sheet for a member (COURTAL-162, F3): when sign-up opens; while it is open,
 * "I'm in" (with the position picked above when positions are on) and "Not this week", with when it closes;
 * after answering, "Waiting for the list", "You're a reserve, number {n}" or "You're in", each with Leave.
 * A player sees only their own reason, and only when the rule put them lower.
 */
export function SignUpFooter({
  game,
  picked,
  busy,
  reference,
  onSignUp,
  onNotThisWeek,
  onLeave,
  chat,
}: {
  game: GameDetail & { signUp: NonNullable<GameDetail["signUp"]> };
  picked: string | null;
  busy: boolean;
  reference: GameSheetReference;
  onSignUp: () => void;
  onNotThisWeek: () => void;
  onLeave: () => void;
  /** The group chat button, for a player who is in. */
  chat: React.ReactNode;
}) {
  const t = useMessages().gameSheet;
  const language = useLanguage();
  const { signUp } = game;
  const reason =
    signUp.myReason && (OWN_REASONS as readonly string[]).includes(signUp.myReason)
      ? t.myReasons[signUp.myReason as OwnReason]
      : null;

  if (signUp.state === "not_open") {
    return (
      <p className={styles.closed}>{format(t.signUpOpens, { when: whenAt(signUp.opensAt, t, language) })}</p>
    );
  }

  const leave = (
    <button
      type="button"
      className={styles.rowButton}
      aria-label={t.leaveLabel}
      disabled={busy}
      onClick={onLeave}
    >
      {t.leave}
    </button>
  );

  if (game.myStatus === "signed_up") {
    return (
      <div className={styles.pending} aria-live="polite">
        <span className={styles.pendingText}>
          {t.waitingList}
          <span className={styles.signUpLine}>
            {format(t.decidedAt, { when: whenAt(signUp.closesAt, t, language) })}
          </span>
        </span>
        {leave}
      </div>
    );
  }

  if (game.myStatus === "reserve") {
    return (
      <div className={styles.pending} aria-live="polite">
        <span className={styles.pendingText}>
          {format(t.reserve, { n: game.myReservePlace ?? 1 })}
          <span className={styles.signUpLine}>{reason ?? t.reserveNote}</span>
        </span>
        {leave}
      </div>
    );
  }

  if (game.myStatus === "accepted") {
    return (
      <>
        <div className={styles.in} aria-live="polite">
          <span className={styles.inText}>{t.in}</span>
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
        {chat}
      </>
    );
  }

  // Not answered yet, or "Not this week": sign up, or say no.
  const needsPosition = game.positionsEnabled && !picked;
  const position = picked ? (reference.positions[picked]?.inSentence ?? picked) : null;
  return (
    <div className={styles.signUpFooter}>
      <p className={styles.signUpWhen} aria-live="polite">
        {game.myStatus === "declined_week"
          ? t.saidNo
          : signUp.state === "open"
            ? format(t.signUpCloses, { when: whenAt(signUp.closesAt, t, language) })
            : null}
      </p>
      <div className={styles.signUpButtons}>
        {game.myStatus === "declined_week" ? null : (
          <Button variant="white" disabled={busy} onClick={onNotThisWeek}>
            {t.notThisWeek}
          </Button>
        )}
        <Button disabled={busy || needsPosition} aria-busy={busy || undefined} onClick={onSignUp}>
          {needsPosition ? t.pickFirst : position ? format(t.imInAs, { position }) : t.imIn}
        </Button>
      </div>
    </div>
  );
}
