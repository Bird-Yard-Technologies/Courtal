"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";

import { SPORT_IMAGES, type SportId } from "@/components/cards/sport-images";
import { showToast } from "@/components/chrome";
import { Button, SegmentedControl } from "@/components/controls";
import { parseEntry, Sheet, useSheetStack } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { browserApi } from "@/lib/api/browser";
import type { components } from "@/lib/api/schema";
import type { ShareReference } from "@/lib/reference";
import { useToday } from "@/lib/use-today";
import { openChat } from "@/features/chat/open-chat";
import { PushAsk } from "@/features/notifications/PushAsk";

import { recalledGame, type Game } from "./game-cache";
import { ShareMenu } from "./ShareMenu";
import { needLine, shareTitle, shortLink, venueLine, whenLine } from "./summary";
import styles from "./share.module.css";

/** The sheet's name in the URL: `?sheet=share:{gameId}`. */
export const SHARE_SHEET = "share";

type InviteLanguage = components["schemas"]["Language"];

/** How long Copy shows "Copied". */
const COPIED_MS = 2000;

/**
 * The game, loaded once per game: from the cache right after Create game, or from the API after a reload.
 * `null` when it could not be loaded.
 */
function useGame(gameId: string | undefined): Game | null | undefined {
  const [loaded, setLoaded] = useState<{ id: string; game: Game | null }>();
  const cached = gameId ? recalledGame(gameId) : undefined;
  const needsLoad = !!gameId && !cached && loaded?.id !== gameId;

  useEffect(() => {
    if (!needsLoad || !gameId) return;
    let current = true;
    browserApi()
      .GET("/api/v1/games/{gameId}", { params: { path: { gameId } } })
      .then(({ data }) => current && setLoaded({ id: gameId, game: data ?? null }))
      .catch(() => current && setLoaded({ id: gameId, game: null }));
    return () => {
      current = false;
    };
  }, [needsLoad, gameId]);

  if (!gameId) return undefined;
  if (cached) return cached;
  return loaded?.id === gameId ? loaded.game : undefined;
}

/** The invite message in one language, from the backend (E3-S4). `null` when it could not be loaded. */
function useInviteMessage(gameId: string | undefined, language: InviteLanguage): string | null | undefined {
  const [messages, setMessages] = useState<Record<string, string | null>>({});
  const key = gameId ? `${gameId}:${language}` : "";

  useEffect(() => {
    if (!gameId || key in messages) return;
    let current = true;
    browserApi()
      .GET("/api/v1/games/{gameId}/invite-message", {
        params: { path: { gameId }, query: { language } },
      })
      .then(({ data }) => current && setMessages((all) => ({ ...all, [key]: data?.text ?? null })))
      .catch(() => current && setMessages((all) => ({ ...all, [key]: null })));
    return () => {
      current = false;
    };
  }, [gameId, language, key, messages]);

  return key ? messages[key] : undefined;
}

/** The game id of the Share sheet in the URL, kept while the sheet slides away. */
function useShareGameId(): string | undefined {
  const stack = useSheetStack();
  let param: string | undefined;
  for (const entry of stack) {
    const parsed = parseEntry(entry);
    if (parsed.name === SHARE_SHEET) param = parsed.param;
  }
  const [last, setLast] = useState(param);
  if (param && param !== last) setLast(param);
  return param ?? last;
}

/**
 * The Share sheet (screenshot 10-share), opened by Create game: the game, its invite link with Copy, the
 * invite message in Romanian or English, and Share invite. Share invite opens the phone's own share sheet;
 * where there is none, as on most desktops, it opens a small menu instead.
 */
export function ShareSheet({ reference }: { reference: ShareReference }) {
  const t = useMessages().share;
  const closeLabel = useMessages().sheet.close;
  const language = useLanguage();
  const today = useToday();
  const gameId = useShareGameId();
  const game = useGame(gameId);

  // Romanian first, as in the prototype: most messages go to Romanian group chats.
  const [inviteLanguage, setInviteLanguage] = useState<InviteLanguage>("ro");
  const message = useInviteMessage(game ? gameId : undefined, inviteLanguage);
  const [copied, setCopied] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const messageHeading = useId();
  const shareButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const shareText = message ?? game?.inviteLink ?? "";

  async function copyLink() {
    if (!game) return;
    try {
      await navigator.clipboard.writeText(game.inviteLink);
      setCopied(true);
    } catch {
      // The browser refused: the link stays on screen to copy by hand.
    }
  }

  async function share() {
    if (!shareText) return;
    const data = { text: shareText };
    if (typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare(data))) {
      try {
        await navigator.share(data);
        return;
      } catch (error) {
        // Closing the share sheet is not an error. Anything else falls back to the menu.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    setMenuOpen(true);
  }

  async function copyMessage() {
    setMenuOpen(false);
    try {
      await navigator.clipboard.writeText(shareText);
      showToast(t.messageCopied);
    } catch {
      // Nothing to confirm: the message stays on screen to copy by hand.
    }
  }

  return (
    <Sheet
      name={SHARE_SHEET}
      title={t.title}
      hideTitle
      closeLabel={closeLabel}
      height={93}
      footer={
        <Button ref={shareButton} fullWidth disabled={!game} onClick={share}>
          <ShareIcon />
          {t.shareInvite}
        </Button>
      }
    >
      <div className={styles.check} aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 24 24">
          <path
            d="m5 12.5 4.5 4.5L19 7.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <p className={`text-sheet-title ${styles.heading}`} aria-hidden="true">
        {t.title}
      </p>

      {game === null ? <p className={styles.failed}>{t.failed}</p> : null}

      <PushAsk moment="created" gameId={game?.id} space="above" />

      {game ? (
        <>
          <div className={styles.summary}>
            <Image
              src={SPORT_IMAGES[game.sportId as SportId] ?? SPORT_IMAGES.football}
              alt=""
              className={styles.image}
              sizes="(min-width: 1024px) 400px, 100vw"
              priority
            />
            <div className={styles.summaryText}>
              <h3 className={styles.gameTitle}>{game.title}</h3>
              <p className={styles.when}>{today ? whenLine(game, reference, t, language, today) : null}</p>
              <p className={styles.meta}>{venueLine(game, reference, t)}</p>
              <p className={styles.meta}>{needLine(game, reference, t)}</p>
            </div>
          </div>

          <div className={styles.linkRow}>
            <LinkIcon />
            <span className={styles.link}>{shortLink(game.inviteLink)}</span>
            <button
              type="button"
              className={styles.copy}
              aria-label={copied ? t.copied : t.copyLink}
              onClick={copyLink}
            >
              {copied ? t.copied : t.copy}
            </button>
            <span className={styles.srOnly} aria-live="polite">
              {copied ? t.copied : ""}
            </span>
          </div>

          <div className={styles.messageHead}>
            <h3 id={messageHeading} className={styles.messageTitle}>
              {t.message}
            </h3>
            <SegmentedControl
              className={styles.languages}
              labelledBy={messageHeading}
              value={inviteLanguage}
              onChange={setInviteLanguage}
              options={[
                { value: "ro", label: <LanguageLabel short="RO" name={t.romanian} /> },
                { value: "en", label: <LanguageLabel short="EN" name={t.english} /> },
              ]}
            />
          </div>
          <p className={styles.message} lang={inviteLanguage} aria-live="polite">
            {message === null ? <span className={styles.failed}>{t.messageFailed}</span> : (message ?? "")}
          </p>

          {/* The chat opens on top, so closing it comes back here. The preview is the invite page itself. */}
          <Button variant="fresh" fullWidth className={styles.chat} onClick={() => openChat(game.id)}>
            {t.openChat}
          </Button>
          <a className={styles.preview} href={`/g/${encodeURIComponent(game.code)}`}>
            {t.preview}
          </a>

          <ShareMenu
            open={menuOpen}
            title={shareTitle(game, reference, t)}
            link={shortLink(game.inviteLink)}
            text={shareText}
            texts={t}
            icons={{ whatsapp: reference.appIcons.whatsapp ?? "", mail: reference.appIcons.mail ?? "" }}
            returnFocus={shareButton}
            onClose={() => setMenuOpen(false)}
            onCopyMessage={copyMessage}
          />
        </>
      ) : null}
    </Sheet>
  );
}

/** "RO" on screen, "Romanian" for screen readers. */
function LanguageLabel({ short, name }: { short: string; name: string }) {
  return (
    <>
      <span aria-hidden="true">{short}</span>
      <span className={styles.srOnly}>{name}</span>
    </>
  );
}

function ShareIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 3.5v11M7.5 8 12 3.5 16.5 8M7 11H6a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 6 21h12a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 18 11h-1"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className={styles.linkIcon}>
      <path
        d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
