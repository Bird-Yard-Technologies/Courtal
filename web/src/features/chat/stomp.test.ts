import { describe, expect, it } from "vitest";

import { decodeFrames, encodeFrame, heartbeats } from "./stomp";

describe("STOMP frames", () => {
  it("writes a frame with its headers, a blank line, the body and a NULL", () => {
    expect(
      encodeFrame({
        command: "SUBSCRIBE",
        headers: { id: "sub-0", destination: "/topic/chats/42" },
        body: "",
      }),
    ).toBe("SUBSCRIBE\nid:sub-0\ndestination:/topic/chats/42\n\n\0");
  });

  it("escapes headers, except in CONNECT", () => {
    expect(encodeFrame({ command: "SEND", headers: { note: "a:b\nc\\" }, body: "" })).toBe(
      "SEND\nnote:a\\cb\\nc\\\\\n\n\0",
    );
    expect(encodeFrame({ command: "CONNECT", headers: { "heart-beat": "10000,10000" }, body: "" })).toBe(
      "CONNECT\nheart-beat:10000,10000\n\n\0",
    );
  });

  it("reads a MESSAGE with a JSON body", () => {
    const [frame] = decodeFrames(
      'MESSAGE\ndestination:/topic/chats/42\ncontent-type:application/json\nsubscription:sub-0\n\n{"type":"closed"}\0',
    );
    expect(frame).toEqual({
      command: "MESSAGE",
      headers: {
        destination: "/topic/chats/42",
        "content-type": "application/json",
        subscription: "sub-0",
      },
      body: '{"type":"closed"}',
    });
  });

  it("reads several frames, Windows line ends and escaped headers, and skips heartbeats", () => {
    const frames = decodeFrames(
      "\n\r\nCONNECTED\r\nversion:1.2\r\nheart-beat:10000,10000\r\n\r\n\0\nERROR\nmessage:a\\cb\n\n\0\n",
    );
    expect(frames.map((f) => f.command)).toEqual(["CONNECTED", "ERROR"]);
    expect(frames[0].headers["heart-beat"]).toBe("10000,10000");
    expect(frames[1].headers.message).toBe("a:b");
  });

  it("reads a body by its content-length, in bytes, whatever it holds", () => {
    const body = "ș\0ă";
    const length = new TextEncoder().encode(body).length;
    const frames = decodeFrames(
      `MESSAGE\ncontent-length:${length}\n\n${body}\0\nMESSAGE\ncontent-length:2\n\n{}\0ERROR\nmessage:x\n\n\0`,
    );
    expect(frames.map((f) => [f.command, f.body])).toEqual([
      ["MESSAGE", body],
      ["MESSAGE", "{}"],
      ["ERROR", ""],
    ]);
    // A length that cannot be right is ignored: the body ends at the NULL.
    expect(decodeFrames("MESSAGE\ncontent-length:99\n\n{}\0")[0].body).toBe("{}");
  });

  it("gives nothing for a message that is only a heartbeat", () => {
    expect(decodeFrames("\n")).toEqual([]);
  });

  it("keeps the first of repeated headers", () => {
    expect(decodeFrames("ERROR\nmessage:first\nmessage:second\n\n\0")[0].headers.message).toBe("first");
  });
});

describe("heartbeats", () => {
  it("takes the larger interval each way, and none when either side offers none", () => {
    expect(heartbeats({ send: 10_000, receive: 10_000 }, "10000,10000")).toEqual({
      send: 10_000,
      expect: 10_000,
    });
    expect(heartbeats({ send: 10_000, receive: 10_000 }, "20000,5000")).toEqual({
      send: 10_000,
      expect: 20_000,
    });
    expect(heartbeats({ send: 10_000, receive: 10_000 }, "0,0")).toEqual({ send: 0, expect: 0 });
    expect(heartbeats({ send: 10_000, receive: 10_000 }, undefined)).toEqual({ send: 0, expect: 0 });
  });
});
