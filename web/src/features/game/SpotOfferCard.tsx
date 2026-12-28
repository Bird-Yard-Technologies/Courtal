"use client";

import { useEffect } from "react";

import { Button } from "@/components/controls";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import type { components } from "@/lib/api/schema";

import { whenAt, type GameDetail } from "./detail";
import type { GameSheetReference } from "./reference";
import styles from "./game.module.css";

export type SpotOffer = components["schemas"]["SpotOffer"];

/**
 * A free spot offered to you (COURTAL-164, F4), at the top of the game sheet that the `spot_offer`
 * notification opens: the game, the position, "Take the spot" and when the offer ends. Once the game has
 * started the offer is over: a plain line and no button.
 */
export function SpotOfferCard({
  game,
  offer,
  expired,
  busy,
  reference,
  onTake,
  onExpired,
}: {
  game: GameDetail;
  offer: SpotOffer;
  /** The offer is over: the game started, or the API said so. */
  expired: boolean;
  busy: boolean;
  reference: GameSheetReference;
  onTake: () => void;
  /** The offer ended while the sheet was open. */
  onExpired: (offer: SpotOffer) => void;
}) {
  const t = useMessages().gameSheet;
  const language = useLanguage();

  // The offer ends when the game starts: then the button goes.
  useEffect(() => {
    const wait = Math.max(0, Date.parse(offer.expiresAt) - Date.now());
    // Timers wait at most about 24 days; an offer that ends later is still open when the sheet closes.
    if (wait > 2 ** 31 - 1) return;
    const timer = setTimeout(() => onExpired(offer), wait);
    return () => clearTimeout(timer);
  }, [offer, onExpired]);
  const over = expired;

  const position = offer.positionId
    ? (reference.positions[offer.positionId]?.label ?? offer.positionId)
    : null;
  return (
    <section className={styles.offer} aria-labelledby={`offer-${offer.id}`}>
      <h3 id={`offer-${offer.id}`} className={styles.offerTitle}>
        {over ? t.offerOver : t.offerTitle}
      </h3>
      <p className={styles.offerLine}>
        {format(t.offerGame, { title: game.title, when: whenAt(offer.startsAt, t, language) })}
      </p>
      {position ? <p className={styles.offerLine}>{format(t.offerPosition, { position })}</p> : null}
      {over ? null : (
        <>
          <Button variant="primary" size="large" fullWidth disabled={busy} onClick={onTake}>
            {offer.asksOrganiser ? t.askForSpot : t.takeSpot}
          </Button>
          <p className={styles.offerEnds}>
            {format(offer.asksOrganiser ? t.offerEndsAsk : t.offerEnds, {
              when: whenAt(offer.expiresAt, t, language),
            })}
          </p>
        </>
      )}
    </section>
  );
}
