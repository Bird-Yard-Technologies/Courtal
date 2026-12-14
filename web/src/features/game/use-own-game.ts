"use client";

import { useCallback, useEffect, useState } from "react";

import { browserApi } from "@/lib/api/browser";

import type { Game, Series } from "./series";

/**
 * Your own game as the organiser's API gives it, for what the game sheet's own answer leaves out: the
 * series of a repeating game, and who has not confirmed this game yet (COURTAL-92). It loads each time the
 * sheet is on top, so also on the way back from Edit game. A load that fails keeps what was there; the
 * sheet then shows the game without its series.
 */
export function useOwnGame(
  gameId: string | undefined,
  onTop: boolean,
): { game: Game | undefined; reload: () => void; setSeries: (series: Series) => void } {
  const [loaded, setLoaded] = useState<{ id: string; game: Game }>();

  const load = useCallback(
    (isCurrent: () => boolean = () => true) => {
      if (!gameId) return;
      browserApi()
        .GET("/api/v1/games/{gameId}", { params: { path: { gameId } } })
        .then(({ data }) => {
          if (data && isCurrent()) setLoaded({ id: gameId, game: data });
        })
        .catch(() => {});
    },
    [gameId],
  );

  useEffect(() => {
    if (!onTop) return;
    let current = true;
    load(() => current);
    return () => {
      current = false;
    };
  }, [onTop, load]);

  const setSeries = useCallback(
    (series: Series) =>
      setLoaded((before) =>
        before && before.id === gameId ? { id: before.id, game: { ...before.game, series } } : before,
      ),
    [gameId],
  );

  return { game: loaded && loaded.id === gameId ? loaded.game : undefined, reload: load, setSeries };
}
