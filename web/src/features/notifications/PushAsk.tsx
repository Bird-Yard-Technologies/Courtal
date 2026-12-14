"use client";

import { useEffect, useState } from "react";

import { showToast } from "@/components/chrome";
import { Button } from "@/components/controls";
import { useMessages } from "@/i18n/client";
import { useMe } from "@/lib/me";

import { turnPushOn, readPushFacts } from "./push";
import { clearPushOffer, rememberNotNow, saidNotNow, usePushOffered, type PushMoment } from "./push-offer";
import { worthAsking } from "./push-support";
import { useNotificationSettings } from "./settings-data";
import styles from "./notifications.module.css";

/**
 * "Get told when people ask to join?", asked at a useful moment (COURTAL-80): in the Share sheet right
 * after you created a game, and above "Waiting for ..." in the game sheet right after you asked to join. It shows only when a tap on its button can turn push on:
 * not when push is on, blocked or impossible here, and not after "Not now" or after turning push off.
 */
export function PushAsk({
  moment,
  gameId,
  space,
}: {
  moment: PushMoment;
  gameId: string | undefined;
  /** Where the card keeps its distance: from what is above it in a sheet's body, or below it in a footer. */
  space: "above" | "below";
}) {
  const t = useMessages().notifications;
  const offered = usePushOffered(moment, gameId);
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;
  const settings = useNotificationSettings(me?.id, offered);
  const publicKey = settings?.pushPublicKey ?? null;
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!offered || !publicKey) return;
    let current = true;
    void readPushFacts(true).then((facts) => current && setAsk(worthAsking(facts, saidNotNow())));
    return () => {
      current = false;
    };
  }, [offered, publicKey]);

  if (!offered || !publicKey || !ask) return null;

  async function turnOn() {
    if (busy || !publicKey) return;
    setBusy(true);
    const result = await turnPushOn(publicKey);
    setBusy(false);
    // Closing the browser's question without an answer leaves this one here.
    if (result === "dismissed") return;
    showToast(result === "on" ? t.turnedOn : result === "blocked" ? t.blockedToast : t.failed);
    if (result !== "failed") clearPushOffer();
  }

  function notNow() {
    rememberNotNow();
    clearPushOffer();
  }

  return (
    <div
      className={`${styles.ask} ${space === "above" ? styles.spaceAbove : styles.spaceBelow}`}
      role="group"
      aria-label={t.title}
    >
      <p className={styles.askText}>{moment === "created" ? t.askCreated : t.askAsked}</p>
      <div className={styles.askButtons}>
        <Button size="medium" disabled={busy} aria-busy={busy || undefined} onClick={turnOn}>
          {t.turnOn}
        </Button>
        <button type="button" className={styles.notNow} disabled={busy} onClick={notNow}>
          {t.notNow}
        </button>
      </div>
    </div>
  );
}
