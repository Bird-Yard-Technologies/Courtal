"use client";

import { GameCard } from "@/components/cards";
import { openSheet } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { browserApi } from "@/lib/api/browser";
import { must, useLoaded } from "@/lib/use-loaded";

import { GAME_SHEET } from "../game/GameSheet";
import { useMyGamesVersion } from "../game/my-games";
import { joinedCardContent, organisedCardContent, type CardReference } from "../games/card";
import { nextGame } from "../games/games";

import styles from "./home.module.css";

/**
 * Your next game, first on Home (COURTAL-331): the day, the time, the place and how many are in. Nothing shows
 * without one, or when your games could not be loaded: the Games tab says so.
 */
export function NextGame({ userId, reference }: { userId: string | undefined; reference: CardReference }) {
  const t = useMessages();
  const language = useLanguage();
  const version = useMyGamesVersion();
  const game = useLoaded(
    userId ? `next:${userId}` : null,
    async () => {
      const [organised, joined] = await Promise.all(
        (["organised", "joined"] as const).map((role) =>
          browserApi()
            .GET("/api/v1/me/games", { params: { query: { role, limit: 20 } } })
            .then(({ data }) => must(data).items),
        ),
      );
      return nextGame(organised, joined, new Date());
    },
    version,
  );
  if (!game) return null;
  const content =
    game.myStatus === "organiser"
      ? organisedCardContent(game, undefined, reference, t.gameCard, language, { yourGame: true })
      : joinedCardContent(game, reference, t.gameCard, language);
  return (
    <section className={styles.section} aria-labelledby="next-game">
      <div className={styles.sectionHead}>
        <h2 id="next-game" className="text-section-title">
          {t.home.nextGame}
        </h2>
      </div>
      <GameCard {...content} onClick={() => openSheet(`${GAME_SHEET}:${game.id}`)} />
    </section>
  );
}
