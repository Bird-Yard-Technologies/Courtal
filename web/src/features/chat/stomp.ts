/*
 * The little of STOMP 1.2 the chat needs (api/CHAT.md): CONNECT, SUBSCRIBE, and reading MESSAGE, ERROR and
 * heartbeats. Messages are sent over REST, never with SEND. Written here rather than added as a library,
 * because this is all of it.
 */

export type Frame = {
  command: string;
  headers: Record<string, string>;
  body: string;
};

const NULL = "\0";

/** STOMP 1.2 header escaping. CONNECT and CONNECTED frames are not escaped. */
function escape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\r/g, "\\r").replace(/\n/g, "\\n").replace(/:/g, "\\c");
}

function unescape(value: string): string {
  return value.replace(/\\([\\rnc])/g, (_, c: string) =>
    c === "r" ? "\r" : c === "n" ? "\n" : c === "c" ? ":" : "\\",
  );
}

/** Writes one frame, ready to send as a WebSocket text message. */
export function encodeFrame({ command, headers, body }: Frame): string {
  const raw = command === "CONNECT" || command === "CONNECTED";
  const lines = Object.entries(headers).map(([key, value]) =>
    raw ? `${key}:${value}` : `${escape(key)}:${escape(value)}`,
  );
  return `${command}\n${lines.map((line) => `${line}\n`).join("")}\n${body}${NULL}`;
}

/**
 * Reads the frames in one WebSocket message. A heartbeat is a lone end of line; it is not a frame, so a
 * message holding only a heartbeat gives an empty list. When a header repeats, the first one counts.
 */
export function decodeFrames(data: string): Frame[] {
  const frames: Frame[] = [];
  for (const chunk of data.split(NULL)) {
    const text = chunk.replace(/^(\r?\n)+/, "");
    if (!text) continue;
    const end = text.search(/\r?\n\r?\n/);
    const head = end === -1 ? text : text.slice(0, end);
    const body = end === -1 ? "" : text.slice(end).replace(/^\r?\n\r?\n/, "");
    const [command, ...lines] = head.split(/\r?\n/);
    const raw = command === "CONNECTED";
    const headers: Record<string, string> = {};
    for (const line of lines) {
      const colon = line.indexOf(":");
      if (colon === -1) continue;
      const key = raw ? line.slice(0, colon) : unescape(line.slice(0, colon));
      if (!(key in headers)) headers[key] = raw ? line.slice(colon + 1) : unescape(line.slice(colon + 1));
    }
    frames.push({ command, headers, body });
  }
  return frames;
}

/**
 * The heartbeat intervals both sides agree on, from what the client offered and the server's
 * `heart-beat` header (STOMP 1.2, "Heart-beating"). 0 means none.
 * - send: how often the client sends one;
 * - expect: how often the server will send one.
 */
export function heartbeats(
  offered: { send: number; receive: number },
  serverHeader: string | undefined,
): { send: number; expect: number } {
  const [serverSend, serverReceive] = (serverHeader ?? "0,0").split(",").map((n) => Number(n) || 0);
  return {
    send: offered.send && serverReceive ? Math.max(offered.send, serverReceive) : 0,
    expect: offered.receive && serverSend ? Math.max(offered.receive, serverSend) : 0,
  };
}
