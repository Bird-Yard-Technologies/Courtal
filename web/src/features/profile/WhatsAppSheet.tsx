"use client";

import { useEffect, useRef, useState } from "react";

import { ConfirmDialog, showToast } from "@/components/chrome";
import { Button, buttonClassName, LoadFailed, SwitchRow } from "@/components/controls";
import { Sheet, useSheetStack } from "@/components/sheet";
import { useMessages } from "@/i18n/client";
import { browserApi, csrfHeaders } from "@/lib/api/browser";
import type { components } from "@/lib/api/schema";

import { WHATSAPP_SHEET } from "./sheet-names";
import { useMyWhatsApp, whatsAppChanged } from "./use-whatsapp";
import styles from "./whatsapp.module.css";

type Link = components["schemas"]["WhatsAppLink"];

/** How often the sheet looks whether the bot linked the number, once WhatsApp was opened. */
const LOOK_MS = 4000;
/** A code is replaced a little before it ends, so that one sent at once still works. */
const SPARE_MS = 30_000;
const CODE_MS = 14 * 60_000;

/**
 * WhatsApp in Profile (COURTAL-278): a link that opens the bot's chat with a one-time code typed in. The bot answers
 * there and asks before it links the number, so this sheet waits and says when it is done. The number is never shown.
 */
export function WhatsAppSheet() {
  const messages = useMessages();
  const t = messages.whatsapp;
  const open = useSheetStack().includes(WHATSAPP_SHEET);
  const mine = useMyWhatsApp(open);
  const linked = !!mine?.linkedAt;
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  async function unlink() {
    setAsking(false);
    setBusy(true);
    try {
      const { response } = await browserApi().DELETE("/api/v1/me/whatsapp", { headers: await csrfHeaders() });
      showToast(response.ok ? t.removed : t.removeFailed);
      whatsAppChanged();
    } catch {
      showToast(t.removeFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet name={WHATSAPP_SHEET} title="WhatsApp" closeLabel={messages.sheet.close}>
      {mine === null ? <LoadFailed className={styles.text} text={t.loadFailed} /> : null}
      {mine && linked ? (
        <>
          <p className={styles.state}>{t.isLinked}</p>
          <p className={styles.text}>{t.linkedText}</p>
          <Reminders on={mine.reminders} />
          <button type="button" className={styles.remove} disabled={busy} onClick={() => setAsking(true)}>
            {t.remove}
          </button>
        </>
      ) : null}
      {mine && !linked ? (
        open && mine.available ? (
          <LinkNumber />
        ) : (
          <p className={styles.text}>{t.off}</p>
        )
      ) : null}
      <ConfirmDialog
        open={asking}
        title={t.removeTitle}
        body={t.removeBody}
        cancelLabel={t.keep}
        confirmLabel={t.remove}
        onCancel={() => setAsking(false)}
        onConfirm={() => void unlink()}
      />
    </Sheet>
  );
}

/** Reminders of booked courts, on WhatsApp or in Courtal (COURTAL-280). It moves at once, and back if it was not saved. */
function Reminders({ on }: { on: boolean }) {
  const t = useMessages().whatsapp;
  const [wanted, setWanted] = useState<boolean | null>(null);

  async function save(next: boolean) {
    setWanted(next);
    let saved = false;
    try {
      const { response } = await browserApi().PUT("/api/v1/me/whatsapp/reminders", {
        body: { enabled: next },
        headers: await csrfHeaders(),
      });
      saved = response.ok;
    } catch {
      // Said below.
    }
    if (!saved) {
      setWanted(!next);
      showToast(t.remindersFailed);
    }
  }

  return (
    <SwitchRow
      className={styles.reminders}
      title={t.reminders}
      description={t.remindersText}
      checked={wanted ?? on}
      onChange={(next) => void save(next)}
    />
  );
}

/** Mounted while there is no number and the sheet is open. */
function LinkNumber() {
  const t = useMessages().whatsapp;
  const [link, setLink] = useState<Link | null>();
  const [asked, setAsked] = useState(0);
  // The code that was opened in WhatsApp, and whether it ran out before the bot answered.
  const [sent, setSent] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const sentUrl = useRef<string | null>(null);

  useEffect(() => {
    let current = true;
    let timer: number | undefined;
    void (async () => {
      try {
        const { data } = await browserApi().POST("/api/v1/me/whatsapp/link", {
          headers: await csrfHeaders(),
        });
        if (!current) return;
        setLink(data ?? null);
        if (!data) return;
        const left = Date.parse(data.expiresAt) - Date.now() - SPARE_MS;
        timer = window.setTimeout(
          () => {
            setExpired(sentUrl.current === data.url);
            setSent(null);
            setAsked((n) => n + 1);
          },
          // A phone whose clock is wrong would see every code as over: then it is replaced as if it had just begun.
          left > 0 ? left : CODE_MS,
        );
      } catch {
        if (current) setLink(null);
      }
    })();
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [asked]);

  // Back from WhatsApp, or while it is open on another screen: is it linked yet?
  useEffect(() => {
    if (!sent) return;
    const look = () => document.visibilityState === "visible" && whatsAppChanged();
    const timer = window.setInterval(look, LOOK_MS);
    document.addEventListener("visibilitychange", look);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [sent]);

  return (
    <>
      <p className={styles.text}>{t.intro}</p>
      <ol className={styles.steps}>
        <li>{t.stepOpen}</li>
        <li>{t.stepSend}</li>
        <li>{t.stepConfirm}</li>
      </ol>
      {link ? (
        <a
          className={buttonClassName({ fullWidth: true })}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            sentUrl.current = link.url;
            setSent(link.url);
            setExpired(false);
          }}
        >
          {t.open}
        </a>
      ) : link === null ? (
        <Button
          fullWidth
          onClick={() => {
            setLink(undefined);
            setAsked((n) => n + 1);
          }}
        >
          {t.tryAgain}
        </Button>
      ) : (
        <Button fullWidth disabled aria-busy>
          {t.open}
        </Button>
      )}
      <p className={styles.note} aria-live="polite">
        {link === null ? t.failed : expired ? t.expired : sent ? t.waiting : t.private}
      </p>
    </>
  );
}
