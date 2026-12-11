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

function readHeaders(lines: string[], raw: boolean): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const line of lines) {
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const key = raw ? line.slice(0, colon) : unescape(line.slice(0, colon));
    if (!(key in headers)) headers[key] = raw ? line.slice(colon + 1) : unescape(line.slice(colon + 1));
  }
  return headers;
}

/**
 * Reads the frames in one WebSocket message. A heartbeat is a lone end of line; it is not a frame, so a
 * message holding only a heartbeat gives an empty list. When a header repeats, the first one counts.
 *
 * A body ends at the first NULL, unless the frame says how long it is (`content-length`, in bytes): then
 * that many bytes are the body, whatever they hold.
 */
export function decodeFrames(data: string): Frame[] {
  const frames: Frame[] = [];
  let rest = data;
  for (;;) {
    rest = rest.replace(/^(\r?\n)+/, "");
    if (!rest) break;
    const end = rest.indexOf(NULL);
    const blank = rest.search(/\r?\n\r?\n/);
    // No blank line before the frame ends: a frame with headers only.
    const headOnly = blank === -1 || (end !== -1 && end < blank);
    const head = headOnly ? (end === -1 ? rest : rest.slice(0, end)) : rest.slice(0, blank);
    const [command, ...lines] = head.split(/\r?\n/);
    const headers = readHeaders(lines, command === "CONNECTED");
    let body = "";
    if (headOnly) {
      rest = end === -1 ? "" : rest.slice(end + 1);
    } else {
      const after = rest.slice(blank).replace(/^\r?\n\r?\n/, "");
      const length = Number(headers["content-length"] ?? Number.NaN);
      const bytes = Number.isInteger(length) && length >= 0 ? new TextEncoder().encode(after) : null;
      if (bytes && bytes.length >= length) {
        body = new TextDecoder().decode(bytes.subarray(0, length));
        rest = new TextDecoder().decode(bytes.subarray(length)).replace(/^\0/, "");
      } else {
        const bodyEnd = after.indexOf(NULL);
        body = bodyEnd === -1 ? after : after.slice(0, bodyEnd);
        rest = bodyEnd === -1 ? "" : after.slice(bodyEnd + 1);
      }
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
