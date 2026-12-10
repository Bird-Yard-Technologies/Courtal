"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { browserApi } from "@/lib/api/browser";

import type { GameDetail } from "./detail";

/** How often the sheet asks again while you wait for the organiser. */
export const POLL_MS = 5000;

type Loaded = { id: string; detail: GameDetail | null };

/**
 * The game sheet's data. While the sheet is open and you are waiting for the organiser, it asks again every
 * few seconds and whenever you come back to the page, so an accept from the organiser's browser shows
 * without a reload. `onLoaded` gets every answer.
 *
 * Returns `undefined` while loading and `null` when the game could not be loaded.
 */
export function useGameDetail(
  gameId: string | undefined,
  open: boolean,
  onLoaded: (detail: GameDetail) => void,
): { detail: GameDetail | null | undefined; reload: () => Promise<GameDetail | null> } {
  const [loaded, setLoaded] = useState<Loaded>();
  const latest = useRef(onLoaded);
  useEffect(() => {
    latest.current = onLoaded;
  });

  const fetchDetail = useCallback(async (id: string): Promise<GameDetail | null> => {
    try {
      const { data } = await browserApi().GET("/api/v1/games/{gameId}/detail", {
        params: { path: { gameId: id } },
      });
      return data ?? null;
    } catch {
      return null;
    }
  }, []);

  const reload = useCallback(async () => {
    if (!gameId) return null;
    const detail = await fetchDetail(gameId);
    setLoaded({ id: gameId, detail });
    if (detail) latest.current(detail);
    return detail;
  }, [gameId, fetchDetail]);

  // Load each time the sheet opens, so reopening it shows the latest state.
  useEffect(() => {
    if (!open || !gameId) return;
    let current = true;
    fetchDetail(gameId).then((detail) => {
      if (!current) return;
      setLoaded({ id: gameId, detail });
      if (detail) latest.current(detail);
    });
    return () => {
      current = false;
    };
  }, [open, gameId, fetchDetail]);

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

  return { detail, reload };
}
