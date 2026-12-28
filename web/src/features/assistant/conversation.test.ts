import { describe, expect, test } from "vitest";

import { clock, follow, NEW_TALK, shownLines, type TalkEvent } from "./conversation";

const after = (...events: TalkEvent[]) => events.reduce(follow, NEW_TALK);

test("a venue's own booking page stays until something else is asked", () => {
  const spoken = (metadata: object): TalkEvent => ({
    type: "response.created",
    response: { id: "r", metadata },
  });
  const link = spoken({ link: "https://example.com/book", venue: "Casa de Padel" });
  expect(after(link, spoken({})).link).toEqual({ url: "https://example.com/book", venue: "Casa de Padel" });
  expect(after(link, spoken({ question: "Rezerv?", asks: "book" })).link).toBeNull();
  expect(after(spoken({ link: "javascript:alert(1)", venue: "x" })).link).toBeNull();
});
const asked: TalkEvent = {
  type: "response.created",
  response: { id: "r1", metadata: { question: "Rezerv tenis?", asks: "book" } },
};

describe("a conversation with the assistant", () => {
  test("keeps the player's words before the answer, also when they are written down after it", () => {
    const talk = after(
      { type: "input_audio_buffer.speech_started", item_id: "a" },
      { type: "input_audio_buffer.committed", item_id: "a" },
      { type: "response.output_audio_transcript.delta", item_id: "b", delta: "La ce " },
      { type: "response.output_audio_transcript.delta", item_id: "b", delta: "oră?" },
      {
        type: "conversation.item.input_audio_transcription.completed",
        item_id: "a",
        transcript: " Vreau tenis ",
      },
    );
    expect(talk.lines).toEqual([
      { id: "a", who: "you", text: "Vreau tenis" },
      { id: "b", who: "assistant", text: "La ce oră?" },
    ]);
  });

  test("shows what it does", () => {
    expect(NEW_TALK.phase).toBe("listening");
    expect(after({ type: "input_audio_buffer.committed", item_id: "a" }).phase).toBe("thinking");
    expect(
      after(
        { type: "input_audio_buffer.committed", item_id: "a" },
        {
          type: "conversation.item.input_audio_transcription.completed",
          item_id: "a",
          transcript: "",
        },
      ).phase,
    ).toBe("listening");
    expect(after({ type: "output_audio_buffer.started" }).phase).toBe("speaking");
    expect(
      after({ type: "output_audio_buffer.started" }, { type: "output_audio_buffer.stopped" }).phase,
    ).toBe("listening");
    expect(after(asked, { type: "response.done", response: { status: "cancelled" } }).phase).toBe(
      "listening",
    );
  });

  test("the question stays while it is said, and goes when it is answered or left behind", () => {
    const said: TalkEvent = {
      type: "response.output_audio_transcript.done",
      response_id: "r1",
      item_id: "b",
      transcript: "Rezerv tenis?",
    };
    expect(after(asked, said).question).toMatchObject({ text: "Rezerv tenis?", asks: "book" });
    expect(after(asked, said, { type: "answered" }).question).toBeNull();
    // On its card, and among the words once the card is gone.
    expect(shownLines(after(asked, said))).toEqual([]);
    expect(shownLines(after(asked, said, { type: "answered" }))).toHaveLength(1);
    expect(after(asked, said, { ...said, response_id: "r2", item_id: "c" }).question).toBeNull();
    const done = after(asked, said, {
      type: "response.created",
      response: { id: "r3", metadata: { did: "yes" } },
    });
    expect(done.question).toBeNull();
    expect(done.changes).toBe(1);
  });

  test("does not trip over what it does not know", () => {
    expect(after({ type: "rate_limits.updated" }, {}, { type: "response.created" })).toMatchObject({
      lines: [],
      question: null,
    });
    const odd = after({ type: "response.created", response: { metadata: { question: "?", asks: "dance" } } });
    expect(odd.question?.asks).toBe("other");
  });

  test("the time left", () => {
    expect(clock(125)).toBe("2:05");
    expect(clock(0)).toBe("0:00");
    expect(clock(-3)).toBe("0:00");
  });
});
