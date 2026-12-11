import type { components } from "@/lib/api/schema";

import { decodeFrames, encodeFrame, heartbeats } from "./stomp";

export type ChatEvent = components["schemas"]["ChatEvent"];

/** Where the connection is: opening, connected and subscribed, or waiting to try again. */
export type LiveStatus = "connecting" | "live" | "offline";

export type LiveHandlers = {
  /** A frame pushed on a chat's topic: a new message, or the chat closing. */
  onEvent: (event: ChatEvent) => void;
  /** Connected and subscribed, the first time or after a drop: time to load what was missed. */
  onLive: () => void;
  /**
   * The server says a chat is not ours (any more): the connection stops for good. With several chats the
   * server does not say which one, and it closes the connection, so the others stop too.
   */
  onGone?: () => void;
  onStatus?: (status: LiveStatus) => void;
};

export type LiveOptions = {
  /** The WebSocket address. By default `/ws` on the website's own address, which forwards it to the API. */
  url?: string;
  /** Extra CONNECT headers: the website sends its CSRF token (api/CHAT.md, "Signing in"). */
  connectHeaders?: () => Promise<Record<string, string>>;
  /** Gets a new session after the server answered `unauthorized`. True when it worked. */
  refreshSession?: () => Promise<boolean>;
  /** For tests. */
  WebSocket?: typeof WebSocket;
};

/** What the client offers: a heartbeat every 10 seconds both ways, as the server does. */
const OFFER = { send: 10_000, receive: 10_000 };
/** A connection that has been silent for this many expected heartbeats is dead. */
const SILENCE_FACTOR = 2.5;
/** A socket that is not connected and subscribed this long after it was made is given up. */
export const CONNECT_TIMEOUT_MS = 15_000;
/** Waits between attempts to reconnect; the last one repeats. */
export const RETRY_DELAYS_MS = [1_000, 2_000, 5_000, 10_000, 30_000];
/**
 * How long after subscribing to load what was missed. The server handles SUBSCRIBE on its own threads and
 * sends no receipt, so this leaves it time to register the subscription first; a message sent in between
 * then arrives live or in the page, and the two are merged by id.
 */
export const CATCH_UP_DELAY_MS = 500;

export function defaultLiveUrl(): string {
  return `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws`;
}

/** The live connection of one chat: the chat sheet's. See `connectChatsLive`. */
export function connectChatLive(chatId: string, handlers: LiveHandlers, options: LiveOptions = {}) {
  return connectChatsLive([chatId], handlers, options);
}

/**
 * The live connection of one or more chats (api/CHAT.md): STOMP over a WebSocket, subscribed to each
 * chat's topic. The Chats inbox uses one connection for all of the user's chats.
 * It reconnects by itself after a drop (a phone going to sleep, a tunnel), with growing waits, and at once
 * when the browser comes back online or the page becomes visible again. After every connect it calls
 * `onLive`, so the chats can load what they missed: the connection does not replay it.
 *
 * Returns a function that closes the connection for good.
 */
export function connectChatsLive(
  chatIds: readonly string[],
  handlers: LiveHandlers,
  options: LiveOptions = {},
) {
  const Socket = options.WebSocket ?? WebSocket;
  const ours = new Set(chatIds);

  let socket: WebSocket | null = null;
  let stopped = false;
  let live = false;
  let attempt = 0;
  let mustRefresh = false;
  /**
   * Whether the session was refreshed, and that worked, since the last time the chat was live. A server
   * that still says `unauthorized` after a fresh session (a CSRF token that does not match, say) is then
   * tried again with the growing waits, not refreshed and reconnected at once over and over. A refresh that
   * failed does not count: the next `unauthorized` tries it again.
   */
  let refreshed = false;
  /** The CONNECT headers are being fetched, or the session refreshed: nothing else opens a socket then. */
  let preparing = false;
  let lastHeard = 0;
  /** How long the server may stay silent before the connection counts as dead; 0 without heartbeats. */
  let silenceLimit = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let connectTimer: ReturnType<typeof setTimeout> | undefined;
  let catchUpTimer: ReturnType<typeof setTimeout> | undefined;
  let beatTimer: ReturnType<typeof setInterval> | undefined;
  let watchTimer: ReturnType<typeof setInterval> | undefined;

  const status = (next: LiveStatus) => handlers.onStatus?.(next);

  const clearTimers = () => {
    clearTimeout(connectTimer);
    clearTimeout(catchUpTimer);
    clearInterval(beatTimer);
    clearInterval(watchTimer);
  };

  /** The socket is gone, however it went: forget it and plan the next attempt. */
  const dropped = (which: WebSocket) => {
    if (which !== socket) return;
    socket = null;
    live = false;
    clearTimers();
    if (stopped) return;
    status("offline");
    if (mustRefresh && options.refreshSession && !refreshed) {
      mustRefresh = false;
      preparing = true;
      void options
        .refreshSession()
        .catch(() => false)
        .then((ok) => {
          preparing = false;
          refreshed = ok;
          if (stopped || socket) return;
          if (ok) open();
          else retryLater();
        });
      return;
    }
    mustRefresh = false;
    retryLater();
  };

  const retryLater = () => {
    clearTimeout(retryTimer);
    const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
    attempt += 1;
    retryTimer = setTimeout(open, delay);
  };

  const send = (which: WebSocket, data: string) => {
    if (which === socket && which.readyState === Socket.OPEN) which.send(data);
  };

  /**
   * Opens a socket, with the CONNECT headers fetched first: fetching them once the socket is open would
   * leave the server waiting for CONNECT, and it closes a connection that says nothing.
   */
  const open = () => {
    if (stopped || socket || preparing) return;
    clearTimeout(retryTimer);
    status("connecting");
    if (!options.connectHeaders) {
      connect({});
      return;
    }
    preparing = true;
    void options
      .connectHeaders()
      // Connect without: the server will say if it needed them.
      .catch(() => ({}))
      .then((extra) => {
        preparing = false;
        if (!stopped && !socket) connect(extra);
      });
  };

  const connect = (extra: Record<string, string>) => {
    let ws: WebSocket;
    try {
      ws = new Socket(options.url ?? defaultLiveUrl(), ["v12.stomp"]);
    } catch {
      status("offline");
      retryLater();
      return;
    }
    socket = ws;
    connectTimer = setTimeout(() => {
      // Neither refused nor connected, as behind a proxy that swallows the handshake: start over.
      ws.close();
      dropped(ws);
    }, CONNECT_TIMEOUT_MS);

    ws.onopen = () => {
      send(
        ws,
        encodeFrame({
          command: "CONNECT",
          headers: {
            "accept-version": "1.2",
            host: window.location.hostname,
            "heart-beat": `${OFFER.send},${OFFER.receive}`,
            ...extra,
          },
          body: "",
        }),
      );
    };

    ws.onmessage = (event: MessageEvent) => {
      if (ws !== socket) return;
      lastHeard = Date.now();
      for (const frame of decodeFrames(typeof event.data === "string" ? event.data : "")) {
        if (frame.command === "CONNECTED") {
          const beats = heartbeats(OFFER, frame.headers["heart-beat"]);
          if (beats.send) beatTimer = setInterval(() => send(ws, "\n"), beats.send);
          silenceLimit = beats.expect * SILENCE_FACTOR;
          if (beats.expect) {
            watchTimer = setInterval(() => {
              if (Date.now() - lastHeard > silenceLimit) {
                // Silent too long, as after a phone's sleep: do not wait for the close handshake.
                ws.close();
                dropped(ws);
              }
            }, beats.expect / 2);
          }
          clearTimeout(connectTimer);
          chatIds.forEach((chatId, index) => {
            const headers = { id: `sub-${index}`, destination: `/topic/chats/${chatId}` };
            send(ws, encodeFrame({ command: "SUBSCRIBE", headers, body: "" }));
          });
          live = true;
          attempt = 0;
          refreshed = false;
          status("live");
          catchUpTimer = setTimeout(() => {
            if (ws === socket && live) handlers.onLive();
          }, CATCH_UP_DELAY_MS);
        } else if (frame.command === "MESSAGE") {
          try {
            const parsed = JSON.parse(frame.body) as ChatEvent;
            if (ours.has(parsed.chatId)) handlers.onEvent(parsed);
          } catch {
            // Not a chat event: ignore it.
          }
        } else if (frame.command === "ERROR") {
          const reason = frame.headers.message;
          if (reason === "unauthorized") {
            mustRefresh = true;
          } else if (reason === "chat-not-found") {
            stop();
            handlers.onGone?.();
          }
        }
      }
    };

    ws.onclose = () => dropped(ws);
    ws.onerror = () => {
      // A close event follows.
    };
  };

  /**
   * Back online, or back to the page: try now instead of waiting out the delay. A connection that went
   * silent while the phone slept is replaced at once rather than at the next heartbeat check.
   */
  const wake = () => {
    if (stopped || document.visibilityState === "hidden") return;
    if (socket && live && silenceLimit && Date.now() - lastHeard > silenceLimit) {
      const ws = socket;
      ws.close();
      dropped(ws);
    }
    if (socket) return;
    attempt = 0;
    open();
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(retryTimer);
    clearTimers();
    window.removeEventListener("online", wake);
    document.removeEventListener("visibilitychange", wake);
    const ws = socket;
    socket = null;
    live = false;
    if (ws) {
      ws.onclose = null;
      ws.onmessage = null;
      if (ws.readyState === Socket.OPEN)
        ws.send(encodeFrame({ command: "DISCONNECT", headers: {}, body: "" }));
      ws.close();
    }
  };

  window.addEventListener("online", wake);
  document.addEventListener("visibilitychange", wake);
  open();
  return stop;
}
