"use client";

import { useEffect, useRef, useState } from "react";

import { bookingsChanged } from "@/features/booking/use-bookings";
import { myGamesChanged } from "@/features/game/my-games";
import { browserApi, csrfHeaders } from "@/lib/api/browser";

import { talk as connect, type EndedBecause } from "./connection";
import { follow, NEW_TALK, type Talk } from "./conversation";
import { voiceChanged } from "./use-voice";

export type Stage =
  | { name: "ready" }
  | { name: "connecting" }
  | { name: "talking"; id: string; endsAt: number }
  | { name: "ended"; because: EndedBecause };

/**
 * One conversation at a time, for as long as `open` is true. Closing the sheet, leaving the page and another app in
 * front of it end it at once.
 */
export function useTalk(open: boolean) {
  const [stage, setStage] = useState<Stage>({ name: "ready" });
  const [talk, setTalk] = useState<Talk>(NEW_TALK);
  const [microphone, setMicrophone] = useState(true);
  const end = useRef<(() => void) | null>(null);

  function finish(next: Stage) {
    end.current?.();
    end.current = null;
    setStage(next);
    voiceChanged();
  }

  function start(withMicrophone: boolean) {
    end.current?.();
    setTalk(NEW_TALK);
    setMicrophone(withMicrophone);
    setStage({ name: "connecting" });
    end.current = connect(withMicrophone, {
      onNoMicrophone: () => setMicrophone(false),
      onStarted: (id, secondsLeft) =>
        setStage({ name: "talking", id, endsAt: Date.now() + secondsLeft * 1000 }),
      onEvent: (event) => {
        setTalk((before) => follow(before, event));
        if (event.type === "response.created" && event.response?.metadata?.did) {
          bookingsChanged();
          myGamesChanged();
        }
      },
      onEnded: (because) => finish({ name: "ended", because }),
    });
  }

  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  });

  useEffect(() => {
    if (!open) return;
    const leave = () => {
      if (end.current) finishRef.current({ name: "ended", because: "finished" });
    };
    const hidden = () => {
      if (document.visibilityState === "hidden") leave();
    };
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", hidden);
      if (end.current) finishRef.current({ name: "ready" });
      else setStage({ name: "ready" });
    };
  }, [open]);

  /** False when it did not reach the assistant. */
  async function type(text: string): Promise<boolean> {
    if (stage.name !== "talking") return false;
    try {
      const { response } = await browserApi().POST(
        "/api/v1/me/voice-conversations/{conversationId}/messages",
        {
          params: { path: { conversationId: stage.id } },
          body: { text },
          headers: await csrfHeaders(),
        },
      );
      if (!response.ok) return false;
      setTalk((before) => follow(before, { type: "typed", item_id: `typed-${before.lines.length}`, text }));
      return true;
    } catch {
      return false;
    }
  }

  async function answer(agreed: boolean): Promise<boolean> {
    if (stage.name !== "talking") return false;
    try {
      const { response } = await browserApi().POST("/api/v1/me/voice-conversations/{conversationId}/answer", {
        params: { path: { conversationId: stage.id } },
        body: { agreed },
        headers: await csrfHeaders(),
      });
      // 409: it was answered by voice at the same moment, so there is nothing left to answer.
      if (!response.ok && response.status !== 409) return false;
      setTalk((before) => follow(before, { type: "answered" }));
      return true;
    } catch {
      return false;
    }
  }

  return {
    stage,
    talk,
    microphone,
    start,
    stop: () => finish({ name: "ended", because: "finished" }),
    type,
    answer,
  };
}
