"use client";

import { useEffect, useRef, useState } from "react";

import { browserApi } from "@/lib/api/browser";
import { useLoadVersion } from "@/lib/load-again";

import { withVenues, type Venue } from "./courts";

/** The venues loaded so far, by any list or search, so the venue sheet and Organise open without waiting. */
const known = new Map<string, Venue>();

/** Keeps venues a list or a search brought, for `knownVenue` and the venue sheet. */
export function rememberVenues(venues: readonly Venue[]) {
  for (const venue of venues) known.set(venue.id, venue);
}

/** A venue loaded before, if any. */
export function knownVenue(venueId: string): Venue | undefined {
  return known.get(venueId);
}

/** One venue: from what was loaded before, or else from the API. Null when it could not be loaded. */
export async function loadVenue(venueId: string): Promise<Venue | null> {
  const before = known.get(venueId);
  if (before) return before;
  try {
    const { data } = await browserApi().GET("/api/v1/venues/{venueId}", { params: { path: { venueId } } });
    if (data) rememberVenues([data]);
    return data ?? null;
  } catch {
    return null;
  }
}

/** How many venues a page has, and how long typing must pause before the venues are asked for. */
const PAGE = 20;
const TYPING_PAUSE_MS = 150;

export type VenueQuery = { cityId: string; sportId: string; q: string; byDistance: boolean };

/**
 * The venues of a city for the search and the sport chip, a page at a time, in the API's order: by distance
 * when the player shared their location, otherwise by name (COURTAL-141).
 * - `venues` is undefined until the first answer and null when it failed. While another search or sport is on
 *   its way the last list stays, with `busy` set.
 * - `total` is how many venues the whole city has, whatever the search and the chip.
 * - `more` loads the next page when `hasMore`; it gives false when that did not work.
 */
export function useVenueList(query: VenueQuery | null): {
  venues: Venue[] | null | undefined;
  total: number | undefined;
  busy: boolean;
  hasMore: boolean;
  more: () => Promise<boolean>;
} {
  const q = query?.q.trim() ?? "";
  const key = query ? JSON.stringify([query.cityId, query.sportId, q, query.byDistance]) : null;
  const again = useLoadVersion();
  const [loaded, setLoaded] = useState<{
    key: string;
    again: number;
    cityId: string;
    venues: Venue[] | null;
    nextCursor: string | null;
  }>();
  const [counted, setCounted] = useState<{ cityId: string; total: number }>();
  const latest = useRef(key);
  useEffect(() => {
    latest.current = key;
  });

  const params = (cursor?: string) => ({
    cityId: query!.cityId,
    sportId: query!.sportId,
    q: q || undefined,
    sort: query!.byDistance ? ("distance" as const) : ("name" as const),
    limit: PAGE,
    cursor,
  });

  useEffect(() => {
    if (!query || !key) return;
    let current = true;
    const { cityId, sportId } = query;
    const load = () => {
      browserApi()
        .GET("/api/v1/venues", { params: { query: params() } })
        .then(({ data }) => {
          if (!data) throw new Error("not loaded");
          rememberVenues(data.items);
          if (!current) return;
          setLoaded({ key, again, cityId, venues: data.items, nextCursor: data.nextCursor ?? null });
          // Every venue of the city was asked for: this is the city's own count.
          if (!q && sportId === "all") setCounted({ cityId, total: data.total ?? data.items.length });
        })
        .catch(
          () =>
            current &&
            // What is there stays when loading it again fails.
            setLoaded((was) =>
              was?.key === key && was.venues ? was : { key, again, cityId, venues: null, nextCursor: null },
            ),
        );
    };
    const timer = window.setTimeout(load, q ? TYPING_PAUSE_MS : 0);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
    // The key stands for the query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, again]);

  // With a search or a chip on, the city's count is asked for on its own.
  const cityId = query?.cityId;
  const needsCount = !!cityId && counted?.cityId !== cityId && (!!q || query?.sportId !== "all");
  useEffect(() => {
    if (!needsCount || !cityId) return;
    let current = true;
    browserApi()
      .GET("/api/v1/venues", { params: { query: { cityId, limit: 1 } } })
      .then(({ data }) => {
        if (current && data) setCounted({ cityId, total: data.total ?? data.items.length });
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [needsCount, cityId, again]);

  // Another city's venues never stay on screen.
  const here =
    query && loaded?.cityId === query.cityId && (loaded.venues || loaded.again === again)
      ? loaded
      : undefined;
  async function more() {
    if (!here?.venues || !here.nextCursor || here.key !== key) return true;
    try {
      const { data } = await browserApi().GET("/api/v1/venues", {
        params: { query: params(here.nextCursor) },
      });
      if (!data) return false;
      rememberVenues(data.items);
      if (latest.current !== here.key) return true;
      setLoaded({
        ...here,
        venues: withVenues(here.venues, data.items),
        nextCursor: data.nextCursor ?? null,
      });
      return true;
    } catch {
      return false;
    }
  }

  return {
    venues: here?.venues,
    total: counted && counted.cityId === cityId ? counted.total : undefined,
    busy: !!query && here?.key !== key,
    hasMore: !!here?.nextCursor && here.key === key,
    more,
  };
}

/**
 * One venue for the venue sheet: from what was loaded before, otherwise from the API, as after a reload.
 * `undefined` while loading, `null` when it could not be loaded.
 */
export function useVenue(venueId: string | undefined): Venue | null | undefined {
  const again = useLoadVersion();
  const [loaded, setLoaded] = useState<{ id: string; again: number; venue: Venue | null }>();
  const cached = venueId ? known.get(venueId) : undefined;
  const here = loaded?.id === venueId && (loaded?.venue || loaded?.again === again) ? loaded : undefined;
  const needsLoad = !!venueId && !cached && !here;

  useEffect(() => {
    if (!needsLoad || !venueId) return;
    let current = true;
    void loadVenue(venueId).then((venue) => current && setLoaded({ id: venueId, again, venue }));
    return () => {
      current = false;
    };
  }, [needsLoad, venueId, again]);

  if (!venueId) return undefined;
  if (cached) return cached;
  return here?.venue;
}
