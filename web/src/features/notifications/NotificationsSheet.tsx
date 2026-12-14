"use client";

import { useEffect, useState } from "react";

import { showToast } from "@/components/chrome";
import { Button, SwitchRow } from "@/components/controls";
import { Sheet, useSheetStack } from "@/components/sheet";
import { useMessages } from "@/i18n/client";
import { useMe } from "@/lib/me";

import { readPushFacts, turnPushOff, turnPushOn } from "./push";
import { rememberNotNow } from "./push-offer";
import { pushState, SHOWN_TYPES, type PushState, type ShownType } from "./push-support";
import { reloadNotificationSettings, saveSetting, useNotificationSettings } from "./settings-data";
import styles from "./notifications.module.css";

/** The notification settings in the URL: `?sheet=notifications`. */
export const NOTIFICATIONS_SHEET = "notifications";

/**
 * The notification settings (COURTAL-80), opened from Profile. Push on this device, with what to do when
 * the browser blocks it or, on an iPhone, needs the site on the Home Screen first; then, for each kind of
 * notification, whether it comes by push and by email.
 */
export function NotificationsSheet() {
  const messages = useMessages();
  const t = messages.notifications;
  const open = useSheetStack().includes(NOTIFICATIONS_SHEET);
  const meState = useMe();
  const userId = meState.status === "ready" ? meState.me.id : undefined;
  // Loaded when the sheet first opens, and kept while it slides away.
  const settings = useNotificationSettings(userId, open);
  const publicKey = settings?.pushPublicKey ?? null;

  /** Where push stands in this browser; undefined until the browser has said. */
  const [device, setDevice] = useState<PushState>();
  const [busy, setBusy] = useState(false);
  const loaded = !!settings;

  // Read again each time the sheet opens: the person may have changed the browser's setting meanwhile.
  useEffect(() => {
    if (!open || !loaded) return;
    let current = true;
    void readPushFacts(publicKey !== null).then((facts) => current && setDevice(pushState(facts)));
    return () => {
      current = false;
    };
  }, [open, loaded, publicKey]);

  async function setPush(on: boolean) {
    if (busy) return;
    setBusy(true);
    if (on) {
      const result = publicKey ? await turnPushOn(publicKey) : "failed";
      if (result === "on") showToast(t.turnedOn);
      else if (result === "failed") showToast(t.failed);
    } else if (await turnPushOff()) {
      // Turned off by hand: the question after creating or joining a game stays away.
      rememberNotNow();
      showToast(t.turnedOff);
    } else {
      showToast(t.failed);
    }
    setDevice(pushState(await readPushFacts(publicKey !== null)));
    setBusy(false);
  }

  async function change(type: ShownType, channel: "email" | "push", on: boolean) {
    if (!(await saveSetting(type, channel, on))) showToast(t.saveFailed);
  }

  const note: Partial<Record<PushState, string>> = {
    "home-screen": t.homeScreen,
    unsupported: t.unsupported,
    unavailable: t.unavailable,
    blocked: t.blocked,
  };
  const rows = settings
    ? SHOWN_TYPES.flatMap((type) => settings.items.filter((item) => item.type === type))
    : [];

  return (
    <Sheet name={NOTIFICATIONS_SHEET} title={t.title} closeLabel={messages.sheet.close} height={93}>
      <div className={styles.body} aria-busy={(open && settings === undefined) || undefined}>
        {settings === null ? (
          <>
            <p className={styles.note}>{t.loadFailed}</p>
            <Button
              size="medium"
              className={styles.retry}
              onClick={() => userId && reloadNotificationSettings(userId)}
            >
              {t.tryAgain}
            </Button>
          </>
        ) : null}

        {settings && device ? (
          <section aria-labelledby="notifications-device">
            <h3 id="notifications-device" className={styles.heading}>
              {t.device}
            </h3>
            {device === "on" || device === "off" ? (
              <SwitchRow
                title={t.push}
                description={t.pushNote}
                checked={device === "on"}
                disabled={busy}
                onChange={setPush}
              />
            ) : (
              <p className={styles.deviceNote}>{note[device]}</p>
            )}
          </section>
        ) : null}

        {settings
          ? (["push", "email"] as const).map((channel) => (
              <section key={channel} aria-labelledby={`notifications-${channel}`}>
                <h3 id={`notifications-${channel}`} className={styles.heading}>
                  {channel === "push" ? t.byPush : t.byEmail}
                </h3>
                <div className={styles.rows}>
                  {rows.map((item) => (
                    <SwitchRow
                      key={item.type}
                      title={t.types[item.type as ShownType]}
                      checked={item[channel]}
                      onChange={(on) => change(item.type as ShownType, channel, on)}
                    />
                  ))}
                </div>
              </section>
            ))
          : null}
      </div>
    </Sheet>
  );
}
