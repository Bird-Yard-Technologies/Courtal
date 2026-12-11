"use client";

import { GameCard } from "@/components/cards";
import { openSheet } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";

import { cardContent, type CardReference, type OpenGame } from "../games/card";

import { GAME_SHEET } from "./GameSheet";
import { useKnownStatus } from "./my-status";

/**
 * An open game's card on Home and the Games tab. Tapping it opens the game sheet. It shows your place in
 * the game as the game sheet last saw it, so asking, cancelling and leaving show on the card at once.
 */
export function OpenGameCard({ game, reference }: { game: OpenGame; reference: CardReference }) {
  const messages = useMessages();
  const language = useLanguage();
  const known = useKnownStatus(game.id);
  const latest = known === undefined ? game : { ...game, myStatus: known };
  return (
    <GameCard
      {...cardContent(latest, reference, messages.gameCard, language)}
      onClick={() => openSheet(`${GAME_SHEET}:${game.id}`)}
    />
  );
}
