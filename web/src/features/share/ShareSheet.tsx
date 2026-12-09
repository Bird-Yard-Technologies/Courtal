"use client";

import { useEffect, useState } from "react";

import { Sheet } from "@/components/sheet";
import { useMessages } from "@/i18n/client";
import { browserApi } from "@/lib/api/browser";

import { recalledGame, type Game } from "./game-cache";
import styles from "./share.module.css";

/** The sheet's name in the URL: `?sheet=share:{gameId}`. */
export const SHARE_SHEET = "share";

/**
 * The Share sheet, opened by Create game. For now it shows the game and its invite link; COURTAL-61 builds
 * the rest of screenshot 10-share (Copy, the message in Romanian and English, Share invite).
 */
export function ShareSheet() {
  const messages = useMessages();
  return (
    <Sheet name={SHARE_SHEET} title={messages.share.title} closeLabel={messages.sheet.close}>
      {(gameId) => (gameId ? <ShareContent key={gameId} gameId={gameId} /> : null)}
    </Sheet>
  );
}

function ShareContent({ gameId }: { gameId: string }) {
  const t = useMessages().share;
  const [game, setGame] = useState<Game | null | undefined>(() => recalledGame(gameId));

  useEffect(() => {
    if (game) return;
    let current = true;
    browserApi()
      .GET("/api/v1/games/{gameId}", { params: { path: { gameId } } })
      .then(({ data }) => {
        if (current) setGame(data ?? null);
      })
      .catch(() => {
        if (current) setGame(null);
      });
    return () => {
      current = false;
    };
  }, [game, gameId]);

  if (game === undefined) return null;
  if (game === null) return <p className="text-secondary">{t.failed}</p>;
  return (
    <div className={styles.summary}>
      <p className="text-card-title">{game.title}</p>
      <p className={styles.link}>{game.inviteLink.replace(/^https?:\/\//, "")}</p>
    </div>
  );
}
