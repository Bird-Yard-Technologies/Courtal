"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { parseEntry, Sheet, useSheetStack } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { format } from "@/i18n/messages";
import { csrfHeaders } from "@/lib/api/browser";
import { useMe } from "@/lib/me";

import { loadGameChat, loadMessages, loadMissed, markRead, refreshSession, sendMessage } from "./chat-api";
import { connectChatLive, type ChatEvent, type LiveStatus } from "./live";
import {
  chatRows,
  chatSubtitle,
  MAX_MESSAGE_LENGTH,
  mergeMessages,
  type Chat,
  type ChatMessage,
} from "./messages";
import { CHAT_SHEET } from "./open-chat";
import styles from "./chat.module.css";

/** Older messages start loading when you scroll this close to the top. */
const LOAD_OLDER_PX = 160;
/** Within this distance of the bottom, a new message scrolls into view; further up, you are reading. */
const STICK_TO_BOTTOM_PX = 80;
/** New messages while the chat is open are marked read at most this often. */
const MARK_READ_MS = 1_000;

/** The game id of the chat sheet in the URL, kept while the sheet slides away, and whether it is open. */
function useChatGameId(): { gameId: string | undefined; open: boolean } {
  const stack = useSheetStack();
  let param: string | undefined;
  for (const entry of stack) {
    const parsed = parseEntry(entry);
    if (parsed.name === CHAT_SHEET) param = parsed.param;
  }
  const [last, setLast] = useState(param);
  if (param && param !== last) setLast(param);
  return { gameId: param ?? last, open: !!param };
}

/**
 * The chat's header, loaded each time the sheet opens, so "closed" and the player count are current.
 * `null` when it could not be loaded, or you are not in the game.
 */
function useGameChat(gameId: string | undefined, open: boolean): Chat | null | undefined {
  const [loaded, setLoaded] = useState<{ id: string; chat: Chat | null }>();

  useEffect(() => {
    if (!open || !gameId) return;
    let current = true;
    void loadGameChat(gameId).then((chat) => current && setLoaded({ id: gameId, chat }));
    return () => {
      current = false;
    };
  }, [gameId, open]);

  return gameId && loaded?.id === gameId ? loaded.chat : undefined;
}

/**
 * The group chat of a game (screenshot 17-chat), opened with `openChat(gameId)`: the game's title and
 * "{n} players, until the game ends", the messages, and a field to write. New messages arrive live (see
 * live.ts). After the game the chat closes: it can still be read, and the field gives way to a short line.
 */
export function ChatSheet() {
  const messages = useMessages();
  const t = messages.chat;
  const { gameId, open } = useChatGameId();
  const chat = useGameChat(gameId, open);

  return (
    <Sheet
      name={CHAT_SHEET}
      title={chat?.title ?? t.title}
      hideTitle
      closeLabel={messages.sheet.close}
      height={90}
    >
      {chat === null ? <p className={styles.failed}>{t.failed}</p> : null}
      {chat ? <ChatRoom key={chat.id} chat={chat} /> : null}
    </Sheet>
  );
}

type Pending = { key: number; text: string };

function ChatRoom({ chat }: { chat: Chat }) {
  const t = useMessages().chat;
  const language = useLanguage();
  const me = useMe();
  const myId = me.me?.id;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [closedHere, setClosedHere] = useState(false);
  // Closed when the header says so, or since it loaded: the live "closed" event, or a send answered 409.
  const readOnly = chat.readOnly || closedHere;
  const [live, setLive] = useState<LiveStatus>("connecting");
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<Pending[]>([]);
  const [notSent, setNotSent] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const nextKey = useRef(0);
  /** What the next redraw does with the scroll position. */
  const scrollIntent = useRef<{ kind: "bottom" } | { kind: "keep"; height: number; top: number } | null>(
    null,
  );
  const known = useRef(new Set<string>());
  const myIdRef = useRef(myId);
  const readTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    myIdRef.current = myId;
    known.current = new Set(messages.map((m) => m.id));
  });

  const nearBottom = () => {
    const el = scroller.current;
    return !el || el.scrollHeight - el.scrollTop - el.clientHeight < STICK_TO_BOTTOM_PX;
  };

  const markReadSoon = useCallback(() => {
    if (readTimer.current) return;
    readTimer.current = setTimeout(() => {
      readTimer.current = undefined;
      if (document.visibilityState !== "hidden") void markRead(chat.id);
    }, MARK_READ_MS);
  }, [chat.id]);
  useEffect(() => () => clearTimeout(readTimer.current), []);

  /** Adds messages that arrived (live, or loaded after a drop), keeping the view at the bottom if it was. */
  const receive = useCallback((incoming: ChatMessage[]) => {
    if (!incoming.length) return;
    if (nearBottom()) scrollIntent.current = { kind: "bottom" };
    setMessages((current) => mergeMessages(current, incoming));
  }, []);

  // The newest page, then marked read.
  useEffect(() => {
    let current = true;
    void loadMessages(chat.id).then((page) => {
      if (!current) return;
      if (!page) {
        setStatus("failed");
        return;
      }
      scrollIntent.current = { kind: "bottom" };
      setMessages((existing) => mergeMessages(existing, page.items));
      setOlderCursor(page.nextCursor);
      setStatus("ready");
      void markRead(chat.id);
    });
    return () => {
      current = false;
    };
  }, [chat.id]);

  // The live connection, for as long as the chat is on screen.
  useEffect(() => {
    const onEvent = (event: ChatEvent) => {
      if (event.type === "closed") {
        setClosedHere(true);
        return;
      }
      const message = event.message;
      if (!message || known.current.has(message.id)) return;
      const mine = !!myIdRef.current && message.sender?.userId === myIdRef.current;
      if (mine) {
        // Our own message, pushed back before the send call answered: it replaces the grey bubble.
        setPending((list) => {
          const index = list.findIndex((p) => p.text === message.text);
          return index === -1 ? list : [...list.slice(0, index), ...list.slice(index + 1)];
        });
      } else {
        if (message.kind === "text") {
          setAnnouncement(
            format(t.said, { name: message.sender?.firstName ?? "", text: message.text ?? "" }),
          );
        }
        markReadSoon();
      }
      receive([message]);
    };
    const onLive = () => {
      void loadMissed(chat.id, known.current).then((missed) => {
        if (!missed) return;
        const anyNew = missed.some((m) => !known.current.has(m.id));
        receive(missed);
        if (anyNew) markReadSoon();
      });
    };
    return connectChatLive(
      chat.id,
      { onEvent, onLive, onStatus: setLive },
      { connectHeaders: () => csrfHeaders(), refreshSession: () => refreshSession() },
    );
  }, [chat.id, receive, markReadSoon, t.said]);

  // Keep the place: at the bottom for new messages, or where you were when older ones load above.
  useLayoutEffect(() => {
    const el = scroller.current;
    const intent = scrollIntent.current;
    if (!el || !intent) return;
    scrollIntent.current = null;
    el.scrollTop =
      intent.kind === "bottom" ? el.scrollHeight : intent.top + (el.scrollHeight - intent.height);
  });

  const loadOlder = useCallback(() => {
    const el = scroller.current;
    if (!olderCursor || loadingOlder || !el) return;
    setLoadingOlder(true);
    void loadMessages(chat.id, olderCursor).then((page) => {
      setLoadingOlder(false);
      if (!page) return;
      const now = scroller.current;
      if (now) scrollIntent.current = { kind: "keep", height: now.scrollHeight, top: now.scrollTop };
      setMessages((current) => mergeMessages(current, page.items));
      setOlderCursor(page.nextCursor);
    });
  }, [chat.id, olderCursor, loadingOlder]);

  // A first page that does not fill the screen cannot be scrolled up: load more until it does.
  useEffect(() => {
    const el = scroller.current;
    if (status === "ready" && el && el.scrollHeight <= el.clientHeight) loadOlder();
  }, [status, messages, loadOlder]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || readOnly) return;
    const key = nextKey.current++;
    setDraft("");
    setNotSent(false);
    scrollIntent.current = { kind: "bottom" };
    setPending((list) => [...list, { key, text }]);
    const result = await sendMessage(chat.id, text);
    const wasPending = (list: Pending[]) => list.some((p) => p.key === key);
    setPending((list) => (wasPending(list) ? list.filter((p) => p.key !== key) : list));
    if (result.ok) {
      scrollIntent.current = { kind: "bottom" };
      setMessages((current) => mergeMessages(current, [result.message]));
    } else if (result.closed) {
      setClosedHere(true);
    } else {
      setNotSent(true);
      setDraft((now) => now || text);
      input.current?.focus();
    }
  }

  const rows = useMemo(
    () => (me.status === "loading" ? [] : chatRows(messages, myId, chat.organiser, t)),
    [me.status, messages, myId, chat.organiser, t],
  );

  return (
    <div className={styles.room} data-live={live} data-read-only={readOnly || undefined}>
      <div className={styles.header}>
        <p className={styles.title} aria-hidden="true">
          {chat.title}
        </p>
        <p className={styles.subtitle}>{chatSubtitle(chat.playerCount, readOnly, t, language)}</p>
      </div>

      <div
        ref={scroller}
        className={styles.scroller}
        role="region"
        aria-label={t.messages}
        aria-busy={status === "loading" || loadingOlder}
        tabIndex={0}
        onScroll={(event) => {
          if (event.currentTarget.scrollTop < LOAD_OLDER_PX) loadOlder();
        }}
      >
        {status === "failed" ? <p className={styles.failed}>{t.failed}</p> : null}
        <ol className={styles.list}>
          {rows.map((row) =>
            row.kind === "system" ? (
              <li key={row.id} className={styles.system}>
                {row.text}
              </li>
            ) : row.kind === "mine" ? (
              <li key={row.id} className={styles.mine}>
                <p className={styles.bubble}>
                  <span className={styles.srOnly}>{t.you}: </span>
                  {row.text}
                </p>
              </li>
            ) : (
              <li key={row.id} className={styles.other}>
                <p className={styles.name}>{row.name}</p>
                <p className={styles.bubble}>{row.text}</p>
              </li>
            ),
          )}
          {pending.map((p) => (
            <li key={`pending-${p.key}`} className={styles.mine} data-pending>
              <p className={styles.bubble}>
                <span className={styles.srOnly}>{t.you}: </span>
                {p.text}
              </p>
            </li>
          ))}
        </ol>
      </div>
      <p className={styles.srOnly} aria-live="polite">
        {announcement}
      </p>

      <div className={styles.footer}>
        {readOnly ? (
          <p className={styles.closed}>{t.closed}</p>
        ) : (
          <>
            {notSent ? (
              <p className={styles.notSent} role="alert">
                {t.notSent}
              </p>
            ) : null}
            <form className={styles.composer} onSubmit={submit}>
              <input
                ref={input}
                className={styles.input}
                type="text"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                aria-label={t.message}
                placeholder={t.message}
                maxLength={MAX_MESSAGE_LENGTH}
                enterKeyHint="send"
                autoComplete="off"
              />
              <button type="submit" className={styles.send} aria-label={t.send}>
                <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M5 12h13M13 6l6 6-6 6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
