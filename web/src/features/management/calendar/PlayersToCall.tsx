"use client";

import { useState } from "react";

import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { bucharestDate, bucharestTime } from "@/lib/dates";

import { Button } from "../ui";
import styles from "./calendar.module.css";
import { dayTitle, phoneText, type PlayerToCall } from "./day";
import { playerCalled } from "./schedule";

/**
 * Players who do not know that their booking was moved or cancelled, because no message could reach them
 * (COURTAL-334). The staff call them and say so here.
 */
export function PlayersToCall({
  players,
  onCalled,
}: {
  players: PlayerToCall[];
  onCalled: (player: PlayerToCall) => void;
}) {
  const t = useMessages().management;
  const language = useLanguage();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function called(player: PlayerToCall) {
    if (busy) return;
    setBusy(player.bookingId);
    setFailed(false);
    const outcome = await playerCalled(player.bookingId);
    setBusy(null);
    if (outcome.status === "done") onCalled(player);
    else setFailed(true);
  }

  return (
    <section aria-label={t.toCall} className={styles.toCall}>
      <p>{t.toCallText}</p>
      <ul>
        {players.map((player) => {
          const name = player.customerName ?? t.player;
          const about = format(player.change === "moved" ? t.toCallMoved : t.toCallCancelled, {
            when: `${dayTitle(bucharestDate(player.startsAt), language)}, ${bucharestTime(player.startsAt)}`,
            court: player.courtName,
          });
          return (
            <li key={player.bookingId}>
              <span>
                <b>{name}</b> {about}
              </span>
              <a href={`tel:${player.customerPhone}`}>{phoneText(player.customerPhone)}</a>
              <Button
                aria-label={format(t.calledPlayer, { name })}
                aria-busy={busy === player.bookingId || undefined}
                onClick={() => void called(player)}
              >
                {t.called}
              </Button>
            </li>
          );
        })}
      </ul>
      <p role="alert" className={styles.toCallProblem}>
        {failed ? t.actionFailed : ""}
      </p>
    </section>
  );
}
