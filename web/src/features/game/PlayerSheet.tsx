"use client";

import { useEffect, useState } from "react";

import { Avatar } from "@/components/cards";
import { ConfirmDialog, showToast } from "@/components/chrome";
import { LoadFailed } from "@/components/controls";
import { openSheet, Sheet, useSheetParam } from "@/components/sheet";
import { format } from "@/i18n";
import { REPORT_SHEET, rememberReported } from "@/features/safety/ReportSheet";
import { reportParam, setBlocked } from "@/features/safety/safety-api";
import { LEVEL_BARS, levelBars, levelText } from "@/features/level/level";
import { useLanguage, useMessages } from "@/i18n/client";
import { browserApi } from "@/lib/api/browser";
import { useLoadVersion } from "@/lib/load-again";

import { positionLine, type PlayerProfile, type PlayerSummary } from "./detail";
import type { GameSheetReference } from "./reference";
import styles from "./game.module.css";

/** The sheet's name in the URL: `?sheet=player:{userId}:{sportId}`. */
export const PLAYER_SHEET = "player";

/** The players last seen on a game sheet, so the player sheet shows the name while the profile loads. */
const seen = new Map<string, PlayerSummary>();

export function rememberPlayer(sportId: string, player: PlayerSummary) {
  if (player.userId) seen.set(`${player.userId}:${sportId}`, player);
}

/**
 * The profile from the API, once per player and sport. `null` when it could not be loaded; opening the
 * sheet again then tries again.
 */
function useProfile(key: string | undefined, open: boolean): PlayerProfile | null | undefined {
  const again = useLoadVersion();
  const [loaded, setLoaded] = useState<{ key: string; again: number; profile: PlayerProfile | null }>();
  const [userId, sportId] = key?.split(":") ?? [];
  const valid = !!userId && !!sportId;
  const have = !!loaded && loaded.key === key && loaded.profile !== null;
  useEffect(() => {
    if (!open || have || !key || !userId || !sportId) return;
    let current = true;
    browserApi()
      .GET("/api/v1/players/{userId}", { params: { path: { userId }, query: { sportId } } })
      .then(({ data }) => current && setLoaded({ key, again, profile: data ?? null }))
      .catch(() => current && setLoaded({ key, again, profile: null }));
    return () => {
      current = false;
    };
  }, [open, have, key, userId, sportId, again]);
  if (key && !valid) return null;
  if (!key || loaded?.key !== key) return undefined;
  // It failed, and is on its way again.
  return loaded.profile || loaded.again === again ? loaded.profile : undefined;
}

/**
 * A player's profile (the prototype's player sheet), on top of the game sheet: their photo or initial
 * and first name, how many games they played, and their level in the game's sport with where they usually play.
 * Never contact details or the last name. Closing it uncovers the game.
 */
export function PlayerSheet({ reference }: { reference: GameSheetReference }) {
  const messages = useMessages();
  const t = messages.gameSheet;
  const language = useLanguage();
  // "{userId}:{sportId}" from the URL.
  const { param: key, open } = useSheetParam(PLAYER_SHEET);
  const profile = useProfile(key, open);
  const summary = key ? seen.get(key) : undefined;
  const userId = key?.split(":")[0];

  // Block and Unblock (COURTAL-171, D29 Q2): what this sheet changed since the profile loaded.
  const [blockedNow, setBlockedNow] = useState<{ userId: string; blocked: boolean }>();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const blocked =
    blockedNow && blockedNow.userId === userId ? blockedNow.blocked : (profile?.blockedByMe ?? false);

  const name = profile?.firstName ?? summary?.firstName ?? "";
  const initial = profile?.initial ?? summary?.initial ?? "";
  const photo = profile ? profile.avatarUrl : summary?.avatarUrl;
  const sportId = profile?.sportId ?? key?.split(":")[1] ?? "";
  // Their level from the sport's survey, or none: what they set before the surveys is not a level (D24).
  const level = profile?.level ?? null;

  async function changeBlock(next: boolean) {
    if (!userId || busy) return;
    setBusy(true);
    const done = await setBlocked(userId, next);
    setBusy(false);
    if (done) {
      setBlockedNow({ userId, blocked: next });
      showToast(format(next ? messages.safety.blocked : messages.safety.unblocked, { name }));
    } else {
      showToast(messages.safety.blockFailed);
    }
  }

  function report() {
    if (!userId) return;
    const param = reportParam({ kind: "player", userId });
    rememberReported(param, { name });
    openSheet(`${REPORT_SHEET}:${param}`);
  }

  return (
    <Sheet
      name={PLAYER_SHEET}
      title={name || t.players}
      closeLabel={messages.sheet.close}
      height={62}
      hideTitle
    >
      <div className={styles.profileHead}>
        {initial ? (
          <Avatar name={initial} photo={photo} tone="you" size="large" />
        ) : (
          <span className={styles.avatarSpace} />
        )}
        <p className={styles.profileName} aria-hidden="true">
          {name}
        </p>
      </div>

      {profile === null ? <LoadFailed className={styles.failed} text={t.playerFailed} /> : null}

      {profile ? (
        <>
          <dl className={styles.stats}>
            <div className={styles.stat}>
              <dt className={styles.statLabel}>{t.gamesStat}</dt>
              <dd className={styles.statValue}>{profile.gamesPlayed}</dd>
            </div>
          </dl>

          <div className={styles.levelCard}>
            <div className={styles.levelHead}>
              <span className={styles.levelSport}>{reference.sports[sportId] ?? sportId}</span>
              <span className={styles.levelName}>
                {level === null ? t.unleveled : levelText(level, language)}
              </span>
            </div>
            {/* One bar per whole level of the 0 to 7 scale, as on Profile; none is green without a level. */}
            <div className={styles.bars} aria-hidden="true">
              {Array.from({ length: LEVEL_BARS }, (_, i) => (
                <span
                  key={i}
                  className={styles.bar}
                  data-on={(level !== null && i < levelBars(level)) || undefined}
                />
              ))}
            </div>
            <p className={styles.levelLine}>{positionLine(profile, reference, t, language)}</p>
          </div>

          <div className={styles.safetyButtons}>
            <button type="button" className={styles.safetyButton} onClick={report}>
              {messages.safety.report}
            </button>
            <button
              type="button"
              className={styles.safetyButton}
              disabled={busy}
              onClick={() => (blocked ? void changeBlock(false) : setAsking(true))}
            >
              {blocked ? messages.safety.unblock : messages.safety.block}
            </button>
          </div>
        </>
      ) : null}

      <ConfirmDialog
        open={asking}
        title={format(messages.safety.blockTitle, { name })}
        body={format(messages.safety.blockBody, { name })}
        cancelLabel={messages.safety.cancel}
        confirmLabel={messages.safety.block}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          void changeBlock(true);
        }}
      />
    </Sheet>
  );
}
