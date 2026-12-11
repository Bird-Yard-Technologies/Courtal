"use client";

import { useEffect, useState } from "react";

import { browserApi } from "@/lib/api/browser";

import type { Venue } from "./courts";

/** The venues already loaded by the Courts tab, so the venue sheet opens without waiting. */
const known = new Map<string, Venue>();

/** Every venue in a city, as the API sorts them. `undefined` while loading, `null` when it failed. */
export function useVenues(cityId: string | undefined): Venue[] | null | undefined {
  const [loaded, setLoaded] = useState<{ cityId: string; venues: Venue[] | null }>();
  useEffect(() => {
    if (!cityId) return;
    let current = true;
    browserApi()
      .GET("/api/v1/venues", { params: { query: { cityId } } })
      .then(({ data }) => {
        if (!data) throw new Error("not loaded");
        for (const venue of data.items) known.set(venue.id, venue);
        if (current) setLoaded({ cityId, venues: data.items });
      })
      .catch(() => current && setLoaded({ cityId, venues: null }));
    return () => {
      current = false;
    };
  }, [cityId]);
  return cityId && loaded?.cityId === cityId ? loaded.venues : undefined;
}

/**
 * One venue for the venue sheet: from the Courts tab's list when it has it, otherwise from the API, as after
 * a reload. `undefined` while loading, `null` when it could not be loaded.
 */
export function useVenue(venueId: string | undefined): Venue | null | undefined {
  const [loaded, setLoaded] = useState<{ id: string; venue: Venue | null }>();
  const cached = venueId ? known.get(venueId) : undefined;
  const needsLoad = !!venueId && !cached && loaded?.id !== venueId;

  useEffect(() => {
    if (!needsLoad || !venueId) return;
    let current = true;
    browserApi()
      .GET("/api/v1/venues/{venueId}", { params: { path: { venueId } } })
      .then(({ data }) => current && setLoaded({ id: venueId, venue: data ?? null }))
      .catch(() => current && setLoaded({ id: venueId, venue: null }));
    return () => {
      current = false;
    };
  }, [needsLoad, venueId]);

  if (!venueId) return undefined;
  if (cached) return cached;
  return loaded?.id === venueId ? loaded.venue : undefined;
}
