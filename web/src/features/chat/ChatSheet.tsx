"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { parseEntry, Sheet, useSheetStack } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { format } from "@/i18n/messages";
import { csrfHeaders } from "@/lib/api/browser";
import { bucharestTime, bucharestToday } from "@/lib/dates";
import { useMe } from "@/lib/me";

import { loadGameChat, loadMessages, loadMissed, markRead, refreshSession, sendMessage } from "./chat-api";
import { chatClosed, chatOpened } from "./inbox-store";
import { connectChatLive, RETRY_DELAYS_MS, type ChatEvent, type LiveStatus } from "./live";
import {
  chatRows,
  chatSubtitle,
  compareMessages,
  MAX_MESSAGE_LENGTH,
  mergeMessages,
  withDays,
  type Chat,
  type ChatMessage,
} from "./messages";
import { CHAT_SHEET } from "./open-chat";
import { MessageMenu } from "@/features/safety/MessageMenu";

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

  // The Chats inbox and Home's badge count this chat as read while it is open.
  useEffect(() => {
    if (!open || !gameId) return;
    chatOpened(gameId);
    return () => chatClosed(gameId);
  }, [open, gameId]);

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
  // Whose messages are yours is not known before /me answers, so no message is drawn until then.
  const shown = me.status !== "loading";

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  /** `gone`: the chat is not yours any more, because you left the game or were removed. */
  const [status, setStatus] = useState<"loading" | "ready" | "failed" | "gone">("loading");
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [closedHere, setClosedHere] = useState(false);
  // Closed when the header says so, or since it loaded: the live "closed" event, or a send answered 409.
  const readOnly = chat.readOnly || closedHere;
  const gone = status === "gone";
  const [live, setLive] = useState<LiveStatus>("connecting");
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<Pending[]>([]);
  const [notSent, setNotSent] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const nextKey = useRef(0);
  /** The message that got no answer, for sending it again. */
  const unsent = useRef<{ text: string; requestKey: string } | null>(null);
  /** What the next redraw does with the scroll position. */
  const scrollIntent = useRef<{ kind: "bottom" } | { kind: "keep"; height: number; top: number } | null>(
    null,
  );
  /** Every message the chat has, oldest first, changed at once; the state follows it. */
  const list = useRef<ChatMessage[]>([]);
  /** Their ids, so a message arriving twice is never added twice. */
  const known = useRef(new Set<string>());
  /** Whether the chat has its newest page, and with it where the older messages start. */
  const started = useRef(false);
  /** Goes up each time the chat starts over, so a page of older messages asked for before is dropped. */
  const generation = useRef(0);
  const loadingOlderNow = useRef(false);
  const myIdRef = useRef(myId);
  const readTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Something arrived that the server has not been told is read: the page was hidden, or the call failed. */
  const unread = useRef(false);

  useEffect(() => {
    myIdRef.current = myId;
  });

  const nearBottom = () => {
    const el = scroller.current;
    return !el || el.scrollHeight - el.scrollTop - el.clientHeight < STICK_TO_BOTTOM_PX;
  };

  /** Marks the chat read, or notes that it is still to do: a chat on a hidden page has not been read. */
  const read = useCallback(() => {
    if (document.visibilityState === "hidden") {
      unread.current = true;
      return;
    }
    unread.current = false;
    void markRead(chat.id).then((ok) => {
      if (!ok) unread.current = true;
    });
  }, [chat.id]);

  const markReadSoon = useCallback(() => {
    if (readTimer.current) return;
    readTimer.current = setTimeout(() => {
      readTimer.current = undefined;
      read();
    }, MARK_READ_MS);
  }, [read]);
  useEffect(() => () => clearTimeout(readTimer.current), []);

  // Back on the page: what arrived meanwhile is read now.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && unread.current) read();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [read]);

  const show = useCallback((next: ChatMessage[]) => {
    list.current = next;
    known.current = new Set(next.map((m) => m.id));
    setMessages(next);
  }, []);

  /**
   * Adds the messages not on screen yet, and says where the view goes: to the bottom, to the bottom only if
   * it was there ("follow", for messages that arrive), or where it was ("keep", for older ones above). With
   * nothing new nothing is redrawn, so no scroll is left waiting for a later redraw. True when one was new.
   */
  const addMessages = useCallback(
    (incoming: ChatMessage[], view: "bottom" | "follow" | "keep") => {
      const fresh = incoming.filter((m) => !known.current.has(m.id));
      if (!fresh.length) return false;
      const el = scroller.current;
      if (view === "bottom" || (view === "follow" && nearBottom())) {
        scrollIntent.current = { kind: "bottom" };
      } else if (view === "keep" && el) {
        scrollIntent.current = { kind: "keep", height: el.scrollHeight, top: el.scrollTop };
      }
      show(mergeMessages(list.current, fresh));
      return true;
    },
    [show],
  );

  /**
   * Starts from the newest messages: the first page, or what catching up found when it could not reach what
   * was on screen. Older messages load from `cursor` as you scroll up, so nothing is skipped in between.
   * Messages that arrived live in the meantime are newer than all of these and stay.
   */
  const startFrom = useCallback(
    (newest: ChatMessage[], cursor: string | null) => {
      const base = mergeMessages([], newest);
      const last = base[base.length - 1];
      const later = last ? list.current.filter((m) => compareMessages(m, last) > 0) : list.current;
      started.current = true;
      generation.current += 1;
      scrollIntent.current = { kind: "bottom" };
      show(mergeMessages(base, later));
      setOlderCursor(cursor);
      setStatus("ready");
    },
    [show],
  );

  // The newest page, then marked read. One that could not be loaded is asked for again, with growing waits.
  useEffect(() => {
    let current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = (attempt: number) => {
      void loadMessages(chat.id).then((page) => {
        if (!current) return;
        if (page === "gone") {
          setStatus("gone");
        } else if (page === "failed") {
          // Catching up may have brought the messages in the meantime.
          if (started.current) return;
          setStatus("failed");
          const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
          timer = setTimeout(() => load(attempt + 1), delay);
        } else {
          if (started.current) addMessages(page.items, "follow");
          else startFrom(page.items, page.nextCursor);
          read();
        }
      });
    };
    load(0);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [chat.id, addMessages, startFrom, read]);

  // The live connection, for as long as the chat is on screen and yours.
  useEffect(() => {
    if (gone) return;
    let current = true;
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
      addMessages([message], "follow");
    };
    const onLive = () => {
      // Before the newest page is there, every id is new: ask for that page, not for what was missed.
      void loadMissed(chat.id, started.current ? known.current : new Set()).then((missed) => {
        if (!current || missed === "failed") return;
        if (missed === "gone") {
          setStatus("gone");
          return;
        }
        if (missed.joins) {
          if (addMessages(missed.messages, "follow")) markReadSoon();
        } else {
          startFrom(missed.messages, missed.olderCursor);
          markReadSoon();
        }
      });
    };
    const stop = connectChatLive(
      chat.id,
      { onEvent, onLive, onGone: () => setStatus("gone"), onStatus: setLive },
      { connectHeaders: () => csrfHeaders(), refreshSession: () => refreshSession() },
    );
    return () => {
      current = false;
      stop();
    };
  }, [chat.id, gone, addMessages, startFrom, markReadSoon, t.said]);

  // Keep the place: at the bottom for new messages, or where you were when older ones load above. Until
  // the messages are drawn there is no place to keep, and the wish waits.
  useLayoutEffect(() => {
    const el = scroller.current;
    const intent = scrollIntent.current;
    if (!el || !intent || !shown) return;
    scrollIntent.current = null;
    el.scrollTop =
      intent.kind === "bottom" ? el.scrollHeight : intent.top + (el.scrollHeight - intent.height);
  });

  const loadOlder = useCallback(() => {
    // A ref, not the state: scroll events come faster than redraws.
    if (!olderCursor || loadingOlderNow.current) return;
    loadingOlderNow.current = true;
    setLoadingOlder(true);
    const asked = generation.current;
    void loadMessages(chat.id, olderCursor).then((page) => {
      loadingOlderNow.current = false;
      setLoadingOlder(false);
      if (page === "gone") setStatus("gone");
      // The chat started over meanwhile: this page belongs before messages that are no longer there.
      if (typeof page === "string" || asked !== generation.current) return;
      addMessages(page.items, "keep");
      setOlderCursor(page.nextCursor);
    });
  }, [chat.id, olderCursor, addMessages]);

  // A first page that does not fill the screen cannot be scrolled up: load more until it does.
  useEffect(() => {
    const el = scroller.current;
    if (shown && status === "ready" && el && el.scrollHeight <= el.clientHeight) loadOlder();
  }, [shown, status, messages, loadOlder]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || readOnly) return;
    const key = nextKey.current++;
    setDraft("");
    setNotSent(false);
    scrollIntent.current = { kind: "bottom" };
    setPending((list) => [...list, { key, text }]);
    // Sent again after no answer came, it may be there already: the same key keeps it one message.
    const requestKey = unsent.current?.text === text ? unsent.current.requestKey : crypto.randomUUID();
    // Taken once: the same words said again meanwhile are another message.
    unsent.current = null;
    const result = await sendMessage(chat.id, text, requestKey);
    const wasPending = (list: Pending[]) => list.some((p) => p.key === key);
    setPending((list) => (wasPending(list) ? list.filter((p) => p.key !== key) : list));
    if (!result.ok && result.why === "failed") unsent.current = { text, requestKey };
    if (result.ok) {
      addMessages([result.message], "bottom");
    } else if (result.why === "closed") {
      setClosedHere(true);
    } else if (result.why === "gone") {
      setStatus("gone");
    } else {
      setNotSent(true);
      // Back into the field, in front of anything typed since, so neither is lost.
      setDraft((now) => (now.trim() ? `${text} ${now}` : text));
      input.current?.focus();
    }
  }

  const rows = useMemo(
    () => (shown ? withDays(chatRows(messages, myId, chat.organiser, t), bucharestToday(), t, language) : []),
    [shown, messages, myId, chat.organiser, t, language],
  );

  if (gone) {
    return (
      <div className={styles.room}>
        <div className={styles.header}>
          <p className={styles.title} aria-hidden="true">
            {chat.title}
          </p>
        </div>
        <p className={styles.gone}>{t.gone}</p>
      </div>
    );
  }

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
            row.kind === "day" ? (
              <li key={row.id} className={styles.day} data-day>
                {row.text}
              </li>
            ) : row.kind === "system" ? (
              <li key={row.id} className={styles.system}>
                {row.text}
              </li>
            ) : row.kind === "mine" ? (
              <li key={row.id} className={styles.mine}>
                <p className={styles.bubble}>
                  <span className={styles.srOnly}>{t.you}: </span>
                  {row.text}
                </p>
                <SentAt at={row.sentAt} />
              </li>
            ) : (
              <li key={row.id} className={styles.other}>
                <p className={styles.name}>{row.name}</p>
                <div className={styles.otherRow}>
                  <p className={styles.bubble}>{row.text}</p>
                  {/* Report, from the message's menu (COURTAL-171) */}
                  <MessageMenu messageId={row.id} name={row.name} text={row.text} />
                </div>
                <SentAt at={row.sentAt} />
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

/** "18:05", under a message. */
function SentAt({ at }: { at: string }) {
  return (
    <time className={styles.time} dateTime={at}>
      {bucharestTime(at)}
    </time>
  );
}
