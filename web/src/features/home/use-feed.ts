"use client";

import { useEffect, useRef, useState } from "react";

import { browserApi, csrfHeaders } from "@/lib/api/browser";

import { listLoaded } from "../game/my-status";
import type { OpenGame } from "../games/card";

import { appended, replaced, toggled, type FeedItem } from "./feed";

type Loaded = { key: string; items: FeedItem[] | null; nextCursor: string | null };

export type Feed = {
  /** The achievements, newest first. `null` when they could not be loaded, `undefined` while on their way. */
  items: FeedItem[] | null | undefined;
  /** Whether there are older ones to show. */
  hasMore: boolean;
  loadingMore: boolean;
  /** Loads the next page. False when it could not be loaded. */
  more(): Promise<boolean>;
  /** Cheers an item, or takes the cheer back. It shows at once; false when it could not be saved. */
  cheer(item: FeedItem): Promise<boolean>;
};

/**
 * The achievements of What's happening (decision D10): yours and those of the people you played with,
 * for one sport or all of them. Loaded when Home shows and when the main sport changes.
 */
export function useFeed(userId: string | undefined, sportId: string): Feed {
  const key = userId ? `${userId}:${sportId}` : "";
  const [loaded, setLoaded] = useState<Loaded>();
  const [loadingMore, setLoadingMore] = useState(false);
  /** The items whose cheer is on its way, each with what the save leaves: a second tap waits its turn. */
  const saving = useRef(new Map<string, Promise<FeedItem>>());

  useEffect(() => {
    if (!key) return;
    let current = true;
    browserApi()
      .GET("/api/v1/feed", { params: { query: { sportId } } })
      .then(({ data }) => {
        if (current) setLoaded({ key, items: data?.items ?? null, nextCursor: data?.nextCursor ?? null });
      })
      .catch(() => current && setLoaded({ key, items: null, nextCursor: null }));
    return () => {
      current = false;
    };
  }, [key, sportId]);

  const now = loaded?.key === key ? loaded : undefined;

  /** Changes the list, unless another account's or sport's list has taken its place meanwhile. */
  function change(apply: (was: Loaded & { items: FeedItem[] }) => Loaded) {
    setLoaded((was) => (was?.key === key && was.items ? apply({ ...was, items: was.items }) : was));
  }

  return {
    items: now?.items,
    hasMore: !!now?.nextCursor,
    loadingMore,
    async more() {
      const cursor = now?.nextCursor;
      if (!cursor || loadingMore) return true;
      setLoadingMore(true);
      try {
        const { data } = await browserApi().GET("/api/v1/feed", { params: { query: { sportId, cursor } } });
        if (!data) return false;
        change((was) => ({ ...was, items: appended(was.items, data.items), nextCursor: data.nextCursor }));
        return true;
      } catch {
        return false;
      } finally {
        setLoadingMore(false);
      }
    },
    async cheer(item) {
      const earlier = saving.current.get(item.id);
      const show = (next: FeedItem) => change((was) => ({ ...was, items: replaced(was.items, next) }));
      let saved = true;
      const answer = (async () => {
        // A second tap while the first is on its way starts from what the first one leaves.
        const was = earlier ? await earlier : item;
        show(toggled(was));
        try {
          const api = browserApi();
          const options = { params: { path: { itemId: was.id } }, headers: await csrfHeaders(api) };
          const { data } = was.cheeredByMe
            ? await api.DELETE("/api/v1/feed/{itemId}/cheer", options)
            : await api.PUT("/api/v1/feed/{itemId}/cheer", options);
          saved = !!data;
          // The backend's count is the true one: others may have cheered meanwhile.
          show(data ?? was);
          return data ?? was;
        } catch {
          saved = false;
          show(was);
          return was;
        }
      })();
      saving.current.set(item.id, answer);
      await answer;
      if (saving.current.get(item.id) === answer) saving.current.delete(item.id);
      return saved;
    },
  };
}

/**
 * The open games that match your profile (decision D10), soonest first: the first page is enough for the
 * row in What's happening. `null` when they could not be loaded, `undefined` while on their way.
 */
export function useFeedGames(userId: string | undefined): OpenGame[] | null | undefined {
  const [loaded, setLoaded] = useState<{ userId: string; games: OpenGame[] | null }>();

  useEffect(() => {
    if (!userId) return;
    let current = true;
    const askedAt = performance.now();
    browserApi()
      .GET("/api/v1/feed/games")
      .then(({ data }) => {
        if (!current) return;
        setLoaded({ userId, games: data?.items ?? null });
        // The list is newer than what the game sheet saw before it was asked for.
        if (data) listLoaded(askedAt);
      })
      .catch(() => current && setLoaded({ userId, games: null }));
    return () => {
      current = false;
    };
  }, [userId]);

  return loaded && loaded.userId === userId ? loaded.games : undefined;
}
