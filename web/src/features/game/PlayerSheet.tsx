"use client";

import { useEffect, useState } from "react";

import { Avatar } from "@/components/cards";
import { parseEntry, Sheet, useSheetStack } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { browserApi } from "@/lib/api/browser";

import { levelLabel, positionLine, type PlayerProfile, type PlayerSummary } from "./detail";
import type { GameSheetReference } from "./reference";
import styles from "./game.module.css";

/** The sheet's name in the URL: `?sheet=player:{userId}:{sportId}`. */
export const PLAYER_SHEET = "player";

/** The players last seen on a game sheet, so the player sheet shows the name while the profile loads. */
const seen = new Map<string, PlayerSummary>();

export function rememberPlayer(sportId: string, player: PlayerSummary) {
  if (player.userId) seen.set(`${player.userId}:${sportId}`, player);
}

/** "{userId}:{sportId}" from the URL, kept while the sheet slides away. */
function usePlayerKey(): string | undefined {
  const stack = useSheetStack();
  let param: string | undefined;
  for (const entry of stack) {
    const parsed = parseEntry(entry);
    if (parsed.name === PLAYER_SHEET) param = parsed.param;
  }
  const [last, setLast] = useState(param);
  if (param && param !== last) setLast(param);
  return param ?? last;
}

/** The profile from the API, once per player and sport. `null` when it could not be loaded. */
function useProfile(key: string | undefined): PlayerProfile | null | undefined {
  const [loaded, setLoaded] = useState<{ key: string; profile: PlayerProfile | null }>();
  const [userId, sportId] = key?.split(":") ?? [];
  const valid = !!userId && !!sportId;
  const needsLoad = valid && loaded?.key !== key;
  useEffect(() => {
    if (!needsLoad || !key || !userId || !sportId) return;
    let current = true;
    browserApi()
      .GET("/api/v1/players/{userId}", { params: { path: { userId }, query: { sportId } } })
      .then(({ data }) => current && setLoaded({ key, profile: data ?? null }))
      .catch(() => current && setLoaded({ key, profile: null }));
    return () => {
      current = false;
    };
  }, [needsLoad, key, userId, sportId]);
  if (key && !valid) return null;
  return key && loaded?.key === key ? loaded.profile : undefined;
}

/**
 * A player's profile (the prototype's player sheet), on top of the game sheet: their initial and first
 * name, how many games they played, and their level in the game's sport with where they usually play.
 * Never contact details or the last name. Closing it uncovers the game.
 */
export function PlayerSheet({ reference }: { reference: GameSheetReference }) {
  const messages = useMessages();
  const t = messages.gameSheet;
  const language = useLanguage();
  const key = usePlayerKey();
  const profile = useProfile(key);
  const summary = key ? seen.get(key) : undefined;

  const name = profile?.firstName ?? summary?.firstName ?? "";
  const initial = profile?.initial ?? summary?.initial ?? "";
  const sportId = profile?.sportId ?? key?.split(":")[1] ?? "";
  const levelIndex = profile ? reference.levels.findIndex((level) => level.id === profile.levelId) : -1;
  const level = profile ? levelLabel(profile.levelId, reference) : "";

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
          <Avatar name={initial} tone="you" size="large" />
        ) : (
          <span className={styles.avatarSpace} />
        )}
        <p className={styles.profileName} aria-hidden="true">
          {name}
        </p>
      </div>

      {profile === null ? <p className={styles.failed}>{t.playerFailed}</p> : null}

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
              {/* No level yet (decision D3): left out until the team decides how to show it. */}
              {level ? <span className={styles.levelName}>{level}</span> : null}
            </div>
            {levelIndex >= 0 ? (
              <div className={styles.bars} aria-hidden="true">
                {reference.levels.map((l, i) => (
                  <span key={l.id} className={styles.bar} data-on={i <= levelIndex || undefined} />
                ))}
              </div>
            ) : null}
            <p className={styles.levelLine}>{positionLine(profile, reference, t, language)}</p>
          </div>
        </>
      ) : null}
    </Sheet>
  );
}
