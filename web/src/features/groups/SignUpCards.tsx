"use client";

import { useEffect, useState } from "react";

import { CardRow, CardRowItem, GameCard } from "@/components/cards";
import { openSheet } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { browserApi } from "@/lib/api/browser";
import type { components } from "@/lib/api/schema";
import { useLoadVersion } from "@/lib/load-again";
import { GAME_SHEET } from "@/features/game/GameSheet";
import { useMyGamesVersion } from "@/features/game/my-games";
import { signUpCardContent, type CardReference } from "@/features/games/card";

type MyGame = components["schemas"]["MyGame"];
type Waiting = MyGame & { startsAt: string; signUpClosesAt: string };

/** The games of my groups whose sign-up is open and that wait for my answer (`listMyGames`, `role=joined`). */
function useWaitingForMe(enabled: boolean): Waiting[] {
  const changed = useMyGamesVersion();
  const again = useLoadVersion();
  const [games, setGames] = useState<Waiting[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    browserApi()
      .GET("/api/v1/me/games", { params: { query: { role: "joined", limit: 100 } } })
      .then(({ data }) => {
        if (!current || !data) return;
        setGames(
          data.items.filter(
            (game): game is Waiting =>
              game.myStatus === null &&
              !!game.signUpClosesAt &&
              !!game.startsAt &&
              game.status === "scheduled",
          ),
        );
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [enabled, changed, again]);
  return games;
}

/**
 * "Sign up" on Home and the Games tab (COURTAL-162, F3): each game of your groups that waits for your answer,
 * as a card that says until when ("Sign up by Sat 20:00"). Nothing shows when none waits.
 */
export function SignUpCards({
  reference,
  enabled,
  className,
  listClassName,
  inARow = false,
}: {
  reference: CardReference;
  enabled: boolean;
  className?: string;
  listClassName?: string;
  /** One row that scrolls sideways, as on Home, instead of a list. */
  inARow?: boolean;
}) {
  const messages = useMessages();
  const language = useLanguage();
  const games = useWaitingForMe(enabled);
  if (!games.length) return null;
  const card = (game: Waiting) => (
    <GameCard
      {...signUpCardContent(game, reference, messages.gameCard, language)}
      onClick={() => openSheet(`${GAME_SHEET}:${game.id}`)}
    />
  );
  return (
    <section aria-labelledby="sign-up-cards" className={className}>
      <h2 id="sign-up-cards" className="text-section-title">
        {messages.games.signUpTitle}
      </h2>
      {inARow ? (
        <CardRow>
          {games.map((game) => (
            <CardRowItem key={game.id}>{card(game)}</CardRowItem>
          ))}
        </CardRow>
      ) : (
        <ul className={listClassName}>
          {games.map((game) => (
            <li key={game.id}>{card(game)}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
