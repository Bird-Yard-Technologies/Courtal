import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CATCH_UP_DELAY_MS,
  CONNECT_TIMEOUT_MS,
  connectChatLive,
  connectChatsLive,
  type ChatEvent,
  type LiveStatus,
} from "./live";
import { decodeFrames } from "./stomp";

const CHAT = "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e";

/** Plays the server's side of a WebSocket. */
class FakeSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 3;
  static all: FakeSocket[] = [];

  readyState = FakeSocket.CONNECTING;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(
    public url: string,
    public protocols: string[],
  ) {
    FakeSocket.all.push(this);
  }

  send(data: string) {
    this.sent.push(data);
  }

  close() {
    this.readyState = FakeSocket.CLOSED;
  }

  accept() {
    this.readyState = FakeSocket.OPEN;
    this.onopen?.();
  }

  push(data: string) {
    this.onmessage?.({ data });
  }

  drop() {
    this.readyState = FakeSocket.CLOSED;
    this.onclose?.();
  }

  frames() {
    return this.sent.flatMap((data) => decodeFrames(data));
  }
}

const last = () => FakeSocket.all[FakeSocket.all.length - 1];
const connected = "CONNECTED\nversion:1.2\nheart-beat:10000,10000\n\n\0";
const event = (chatId: string, id: string) =>
  `MESSAGE\ndestination:/topic/chats/${chatId}\ncontent-type:application/json\n\n${JSON.stringify({
    type: "message",
    chatId,
    message: {
      id,
      chatId,
      kind: "text",
      systemKey: null,
      sender: null,
      text: "Salut",
      sentAt: "2026-12-10T15:00:00Z",
    },
  })}\0`;

function handlers() {
  return {
    onEvent: vi.fn<(event: ChatEvent) => void>(),
    onLive: vi.fn<() => void>(),
    onGone: vi.fn<() => void>(),
    onStatus: vi.fn<(status: LiveStatus) => void>(),
  };
}

async function start(h = handlers(), extra: { refreshSession?: () => Promise<boolean> } = {}) {
  const stop = connectChatLive(CHAT, h, {
    url: "ws://courtal.test/ws",
    connectHeaders: async () => ({ "X-XSRF-TOKEN": "token" }),
    WebSocket: FakeSocket as unknown as typeof WebSocket,
    ...extra,
  });
  // The socket is made once the CONNECT headers are there.
  await vi.advanceTimersByTimeAsync(0);
  return { h, stop };
}

/** Opens the latest socket and answers CONNECT. */
async function handshake() {
  last().accept();
  await vi.advanceTimersByTimeAsync(0);
  last().push(connected);
}

describe("the live connection", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.all = [];
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("connects with STOMP 1.2, the CSRF token and heartbeats, subscribes, then asks to catch up", async () => {
    const { h, stop } = await start();
    expect(last().url).toBe("ws://courtal.test/ws");
    expect(last().protocols).toEqual(["v12.stomp"]);
    await handshake();

    const [connect, subscribe] = last().frames();
    expect(connect.command).toBe("CONNECT");
    expect(connect.headers).toMatchObject({
      "accept-version": "1.2",
      "heart-beat": "10000,10000",
      "X-XSRF-TOKEN": "token",
    });
    expect(subscribe).toEqual({
      command: "SUBSCRIBE",
      headers: { id: "sub-0", destination: `/topic/chats/${CHAT}` },
      body: "",
    });
    expect(h.onStatus).toHaveBeenLastCalledWith("live");
    expect(h.onLive).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(CATCH_UP_DELAY_MS);
    expect(h.onLive).toHaveBeenCalledOnce();
    stop();
  });

  it("passes on this chat's events and ignores others", async () => {
    const { h, stop } = await start();
    await handshake();
    last().push(event(CHAT, "m1"));
    last().push(event("another", "m2"));
    last().push("\n");
    expect(h.onEvent).toHaveBeenCalledOnce();
    expect(h.onEvent.mock.calls[0][0]).toMatchObject({ type: "message", message: { id: "m1" } });
    stop();
  });

  it("reconnects after a drop, waiting longer each time, and catches up again", async () => {
    const { h, stop } = await start();
    await handshake();
    await vi.advanceTimersByTimeAsync(CATCH_UP_DELAY_MS);

    last().drop();
    expect(h.onStatus).toHaveBeenLastCalledWith("offline");
    await vi.advanceTimersByTimeAsync(999);
    expect(FakeSocket.all).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(FakeSocket.all).toHaveLength(2);

    last().drop();
    await vi.advanceTimersByTimeAsync(1_999);
    expect(FakeSocket.all).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(FakeSocket.all).toHaveLength(3);

    await handshake();
    await vi.advanceTimersByTimeAsync(CATCH_UP_DELAY_MS);
    expect(h.onLive).toHaveBeenCalledTimes(2);

    // Connected again, so the next drop starts from the shortest wait.
    last().drop();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeSocket.all).toHaveLength(4);
    stop();
  });

  it("tries again at once when the browser comes back online", async () => {
    const { stop } = await start();
    await handshake();
    last().drop();
    window.dispatchEvent(new Event("online"));
    // Well before the first wait of a second is over.
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeSocket.all).toHaveLength(2);
    stop();
  });

  it("sends heartbeats, and replaces a connection that went silent", async () => {
    const { h, stop } = await start();
    await handshake();
    const first = last();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(first.sent.at(-1)).toBe("\n");

    // Nothing from the server for 30 seconds: the connection is dead.
    await vi.advanceTimersByTimeAsync(20_000);
    expect(h.onStatus).toHaveBeenLastCalledWith("offline");
    expect(first.readyState).toBe(FakeSocket.CLOSED);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeSocket.all).toHaveLength(2);
    stop();
  });

  it("refreshes the session when the server says unauthorized, then connects again", async () => {
    const refreshSession = vi.fn(async () => true);
    const { stop } = await start(handlers(), { refreshSession });
    last().accept();
    await vi.advanceTimersByTimeAsync(0);
    last().push("ERROR\nmessage:unauthorized\n\n\0");
    last().drop();
    await vi.advanceTimersByTimeAsync(0);
    expect(refreshSession).toHaveBeenCalledOnce();
    expect(FakeSocket.all).toHaveLength(2);
    stop();
  });

  it("waits before trying again when the server still says unauthorized after a refresh", async () => {
    const refreshSession = vi.fn(async () => true);
    const { stop } = await start(handlers(), { refreshSession });
    const refuse = async () => {
      last().accept();
      await vi.advanceTimersByTimeAsync(0);
      last().push("ERROR\nmessage:unauthorized\n\n\0");
      last().drop();
      await vi.advanceTimersByTimeAsync(0);
    };
    await refuse();
    expect(refreshSession).toHaveBeenCalledOnce();
    expect(FakeSocket.all).toHaveLength(2);
    // Refused again with the fresh session: no second refresh, and no new socket until the first wait.
    await refuse();
    expect(refreshSession).toHaveBeenCalledOnce();
    expect(FakeSocket.all).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeSocket.all).toHaveLength(3);
    // Once live again, a later unauthorized refreshes again.
    await handshake();
    last().push("ERROR\nmessage:unauthorized\n\n\0");
    last().drop();
    await vi.advanceTimersByTimeAsync(0);
    expect(refreshSession).toHaveBeenCalledTimes(2);
    expect(FakeSocket.all).toHaveLength(4);
    stop();
  });

  it("tries the refresh again after one that failed", async () => {
    let works = false;
    const refreshSession = vi.fn(async () => {
      if (!works) throw new TypeError("offline");
      return true;
    });
    const { stop } = await start(handlers(), { refreshSession });
    const refuse = async () => {
      last().accept();
      await vi.advanceTimersByTimeAsync(0);
      last().push("ERROR\nmessage:unauthorized\n\n\0");
      last().drop();
      await vi.advanceTimersByTimeAsync(0);
    };
    // The refresh fails: no socket until the first wait is over.
    await refuse();
    expect(refreshSession).toHaveBeenCalledOnce();
    expect(FakeSocket.all).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeSocket.all).toHaveLength(2);
    // Refused again: this time the refresh works, and the chat connects at once.
    works = true;
    await refuse();
    expect(refreshSession).toHaveBeenCalledTimes(2);
    expect(FakeSocket.all).toHaveLength(3);
    stop();
  });

  it("opens no second socket while the session is being refreshed", async () => {
    let done: (ok: boolean) => void = () => {};
    const refreshSession = vi.fn(() => new Promise<boolean>((resolve) => (done = resolve)));
    const { stop } = await start(handlers(), { refreshSession });
    last().accept();
    await vi.advanceTimersByTimeAsync(0);
    last().push("ERROR\nmessage:unauthorized\n\n\0");
    last().drop();
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeSocket.all).toHaveLength(1);
    done(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeSocket.all).toHaveLength(2);
    stop();
  });

  it("has the CSRF token before it opens the socket, and sends CONNECT as soon as it is open", async () => {
    let give: (headers: Record<string, string>) => void = () => {};
    const stop = connectChatLive(CHAT, handlers(), {
      url: "ws://courtal.test/ws",
      connectHeaders: () => new Promise((resolve) => (give = resolve)),
      WebSocket: FakeSocket as unknown as typeof WebSocket,
    });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(FakeSocket.all).toHaveLength(0);
    give({ "X-XSRF-TOKEN": "token" });
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeSocket.all).toHaveLength(1);
    last().accept();
    // No waiting in between: the server closes a connection that says nothing.
    expect(last().frames()[0]).toMatchObject({ command: "CONNECT", headers: { "X-XSRF-TOKEN": "token" } });
    stop();
  });

  it("gives up a socket that neither connects nor closes, and tries again", async () => {
    const { h, stop } = await start();
    const first = last();
    first.accept();
    await vi.advanceTimersByTimeAsync(CONNECT_TIMEOUT_MS);
    expect(first.readyState).toBe(FakeSocket.CLOSED);
    expect(h.onStatus).toHaveBeenLastCalledWith("offline");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeSocket.all).toHaveLength(2);
    // Once connected, the timeout is off.
    await handshake();
    await vi.advanceTimersByTimeAsync(CONNECT_TIMEOUT_MS);
    expect(FakeSocket.all).toHaveLength(2);
    stop();
  });

  it("subscribes to every chat of the inbox on one connection, and passes on their events", async () => {
    const h = handlers();
    const stop = connectChatsLive([CHAT, "second"], h, {
      url: "ws://courtal.test/ws",
      WebSocket: FakeSocket as unknown as typeof WebSocket,
    });
    await handshake();

    expect(FakeSocket.all).toHaveLength(1);
    const subscribes = last()
      .frames()
      .filter((frame) => frame.command === "SUBSCRIBE");
    expect(subscribes.map((frame) => frame.headers)).toEqual([
      { id: "sub-0", destination: `/topic/chats/${CHAT}` },
      { id: "sub-1", destination: "/topic/chats/second" },
    ]);
    last().push(event(CHAT, "m1"));
    last().push(event("second", "m2"));
    last().push(event("another", "m3"));
    expect(h.onEvent.mock.calls.map(([e]) => e.message?.id)).toEqual(["m1", "m2"]);
    stop();
  });

  it("stops for good when the chat is not ours", async () => {
    const { h } = await start();
    await handshake();
    last().push("ERROR\nmessage:chat-not-found\n\n\0");
    expect(h.onGone).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSocket.all).toHaveLength(1);
  });

  it("disconnects when closed, and does not come back", async () => {
    const { h, stop } = await start();
    await handshake();
    stop();
    expect(last().frames().at(-1)?.command).toBe("DISCONNECT");
    expect(last().readyState).toBe(FakeSocket.CLOSED);
    await vi.advanceTimersByTimeAsync(CATCH_UP_DELAY_MS + 60_000);
    window.dispatchEvent(new Event("online"));
    expect(FakeSocket.all).toHaveLength(1);
    expect(h.onLive).not.toHaveBeenCalled();
  });
});
