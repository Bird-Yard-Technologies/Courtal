/**
 * What the assistant's sheet shows, from the voice provider's events on the browser's data channel (COURTAL-306). The
 * server runs everything the assistant does; here is only what is said and which question waits.
 */

export type Asks = "book" | "move" | "cancel" | "other";

export type Line = { id: string; who: "you" | "assistant"; text: string };

export type Talk = {
  phase: "listening" | "thinking" | "speaking";
  lines: Line[];
  /** What the assistant asks before it does anything, with a yes and a no. */
  question: { text: string; asks: Asks; responseId: string; lineId?: string } | null;
  /** The booking page of a venue the assistant cannot book, until it speaks of something else. */
  link: { url: string; venue: string } | null;
  /** Goes up each time something was booked, moved, cancelled or made. */
  changes: number;
};

export const NEW_TALK: Talk = { phase: "listening", lines: [], question: null, link: null, changes: 0 };

/** The parts of the provider's events that are used, and the sheet's own two. */
export type TalkEvent = {
  type?: string;
  item_id?: string;
  response_id?: string;
  transcript?: string;
  delta?: string;
  text?: string;
  response?: {
    id?: string;
    status?: string;
    metadata?: {
      question?: string;
      asks?: string;
      did?: string;
      link?: string;
      venue?: string;
    } | null;
  };
};

const ASKS: readonly string[] = ["book", "move", "cancel", "other"];

function withLine(lines: Line[], id: string, who: Line["who"], text: (before: string) => string): Line[] {
  return lines.some((line) => line.id === id)
    ? lines.map((line) => (line.id === id ? { ...line, text: text(line.text) } : line))
    : [...lines, { id, who, text: text("") }];
}

/** The lines to show: the question's own is on its card for as long as that is there. */
export function shownLines(talk: Talk): Line[] {
  return talk.lines.filter((line) => line.text && line.id !== talk.question?.lineId);
}

/** The question while its own answer is being said; `other` is what is left of it when something else is. */
function questionWhile(talk: Talk, event: TalkEvent, other: Talk["question"]): Talk["question"] {
  return talk.question && talk.question.responseId === event.response_id
    ? { ...talk.question, lineId: event.item_id }
    : other;
}

export function follow(talk: Talk, event: TalkEvent): Talk {
  const id = event.item_id ?? "";
  switch (event.type) {
    case "input_audio_buffer.speech_started":
      return { ...talk, phase: "listening" };
    case "input_audio_buffer.committed":
      // The words come later, often after the answer: their place is kept.
      return { ...talk, phase: "thinking", lines: withLine(talk.lines, id, "you", (text) => text) };
    case "conversation.item.input_audio_transcription.completed":
      return {
        ...talk,
        // A cough: nothing is thought about.
        phase: event.transcript?.trim() || talk.phase !== "thinking" ? talk.phase : "listening",
        lines: withLine(talk.lines, id, "you", () => event.transcript?.trim() ?? ""),
      };
    case "response.created": {
      const metadata = event.response?.metadata;
      return {
        ...talk,
        phase: "thinking",
        changes: talk.changes + (metadata?.did ? 1 : 0),
        link: metadata?.link?.startsWith("https://")
          ? { url: metadata.link, venue: metadata.venue ?? "" }
          : metadata?.question || metadata?.did
            ? null
            : talk.link,
        question: metadata?.question
          ? {
              text: metadata.question,
              asks: ASKS.includes(metadata.asks ?? "") ? (metadata.asks as Asks) : "other",
              responseId: event.response?.id ?? "",
            }
          : metadata?.did
            ? null
            : talk.question,
      };
    }
    case "response.output_audio_transcript.delta":
      return {
        ...talk,
        lines: withLine(talk.lines, id, "assistant", (text) => text + (event.delta ?? "")),
        question: questionWhile(talk, event, talk.question),
      };
    case "response.output_audio_transcript.done":
      return {
        ...talk,
        lines: withLine(talk.lines, id, "assistant", (text) => event.transcript ?? text),
        // The assistant went on to something else: the buttons would answer what nobody asks any more.
        question: questionWhile(talk, event, null),
      };
    case "output_audio_buffer.started":
      return { ...talk, phase: "speaking" };
    case "output_audio_buffer.stopped":
    case "output_audio_buffer.cleared":
      return { ...talk, phase: "listening" };
    case "response.done":
      return event.response?.status === "cancelled" ? { ...talk, phase: "listening" } : talk;
    case "typed":
      return {
        ...talk,
        phase: "thinking",
        lines: [...talk.lines, { id, who: "you", text: event.text ?? "" }],
      };
    case "answered":
      return { ...talk, phase: "thinking", question: null };
    default:
      return talk;
  }
}

/** "2:05": minutes and seconds left. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
