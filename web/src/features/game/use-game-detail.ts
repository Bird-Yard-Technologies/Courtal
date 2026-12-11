"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { browserApi } from "@/lib/api/browser";

import type { GameDetail } from "./detail";

/** How often the sheet asks again while you wait for the organiser. */
export const POLL_MS = 5000;

type Loaded = { id: string; detail: GameDetail | null };

/**
 * What asking for a game gave:
 * - loaded: the game;
 * - gone: the game does not exist for you (any more);
 * - failed: no answer this time. What the sheet shows stays, and asking again may work.
 */
export type Answer = { kind: "loaded"; detail: GameDetail } | { kind: "gone" } | { kind: "failed" };

async function fetchDetail(id: string): Promise<Answer> {
  try {
    const { data, response } = await browserApi().GET("/api/v1/games/{gameId}/detail", {
      params: { path: { gameId: id } },
    });
    if (data) return { kind: "loaded", detail: data };
    return { kind: response.status === 404 ? "gone" : "failed" };
  } catch {
    return { kind: "failed" };
  }
}

/**
 * The game sheet's data. While the sheet is open and you are waiting for the organiser, it asks again every
 * few seconds and whenever you come back to the page, so an accept from the organiser's browser shows
 * without a reload. `onLoaded` gets every game that arrives.
 *
 * `detail` is `undefined` while loading and `null` when the game could not be loaded. A refresh that fails
 * keeps the game on the sheet. `reload` and `patch` are for the game they were made for: once the sheet
 * shows another game they change nothing.
 */
export function useGameDetail(
  gameId: string | undefined,
  open: boolean,
  onLoaded: (detail: GameDetail) => void,
): {
  detail: GameDetail | null | undefined;
  reload: () => Promise<Answer>;
  patch: (changes: Partial<GameDetail>) => void;
} {
  const [loaded, setLoaded] = useState<Loaded>();
  const latest = useRef({ onLoaded, gameId });
  useEffect(() => {
    latest.current = { onLoaded, gameId };
  });

  const apply = useCallback((id: string, answer: Answer) => {
    // An answer for a game the sheet no longer shows changes nothing.
    if (latest.current.gameId !== id) return;
    if (answer.kind === "loaded") {
      setLoaded({ id, detail: answer.detail });
      latest.current.onLoaded(answer.detail);
    } else if (answer.kind === "gone") {
      setLoaded({ id, detail: null });
    } else {
      setLoaded((before) => (before?.id === id && before.detail ? before : { id, detail: null }));
    }
  }, []);

  const reload = useCallback(async (): Promise<Answer> => {
    if (!gameId) return { kind: "failed" };
    const answer = await fetchDetail(gameId);
    apply(gameId, answer);
    return answer;
  }, [gameId, apply]);

  const patch = useCallback(
    (changes: Partial<GameDetail>) => {
      if (!gameId || latest.current.gameId !== gameId) return;
      setLoaded((before) =>
        before?.id === gameId && before.detail
          ? { id: gameId, detail: { ...before.detail, ...changes } }
          : before,
      );
    },
    [gameId],
  );

  // Load each time the sheet opens, so reopening it shows the latest state.
  useEffect(() => {
    if (!open || !gameId) return;
    let current = true;
    void fetchDetail(gameId).then((answer) => {
      if (current) apply(gameId, answer);
    });
    return () => {
      current = false;
    };
  }, [open, gameId, apply]);

  const detail = loaded && loaded.id === gameId ? loaded.detail : undefined;
  const waiting = open && detail?.myStatus === "requested";

  // Waiting: ask again every few seconds while the page is in view, and when it comes back into view.
  useEffect(() => {
    if (!waiting) return;
    const refresh = () => {
      if (document.visibilityState === "visible") void reload();
    };
    const timer = setInterval(refresh, POLL_MS);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [waiting, reload]);

  return { detail, reload, patch };
}
