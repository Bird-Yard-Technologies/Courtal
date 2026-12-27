"use client";

import { useEffect, useState } from "react";

import { browserApi, csrfHeaders } from "@/lib/api/browser";
import { currentMe, setMe, useMe, type Me } from "@/lib/me";

import { cityNameOf, type Place } from "./place";

type Location = { lat: number; lng: number };

/** How setting the place went: the new user, or why not. */
export type PlaceResult = { ok: true; me: Me } | { ok: false; why: "outside" | "failed" };

/**
 * Sets the player's place (`PUT /api/v1/me/place`, decision D5): from the device's location, which the
 * backend keeps for distances, or from a place picked in the search, which deletes any kept location.
 * The location goes in the body, never the address. The shared user is updated, so every screen shows it.
 */
export async function setMyPlace(body: { location: Location } | { placeId: string }) {
  try {
    const api = browserApi();
    const { data, response } = await api.PUT("/api/v1/me/place", { body, headers: await csrfHeaders(api) });
    if (data) {
      setMe(data);
      return { ok: true, me: data } satisfies PlaceResult;
    }
    // 404 place-not-found: the location is not in a town or commune of Romania.
    return { ok: false, why: response.status === 404 ? "outside" : "failed" } satisfies PlaceResult;
  } catch {
    return { ok: false, why: "failed" } satisfies PlaceResult;
  }
}

/** Finds the place a location is in (`POST /api/v1/places/locate`), without keeping it anywhere. */
export async function locatePlace(
  location: Location,
): Promise<{ ok: true; place: Place } | { ok: false; why: "outside" | "failed" }> {
  try {
    const api = browserApi();
    const { data, response } = await api.POST("/api/v1/places/locate", {
      body: location,
      headers: await csrfHeaders(api),
    });
    if (data) return { ok: true, place: data };
    return { ok: false, why: response.status === 404 ? "outside" : "failed" };
  } catch {
    return { ok: false, why: "failed" };
  }
}

/** City names looked up so far, for every screen. */
const looked: Record<string, string> = {};

/**
 * A city's name where no hook can wait for it (a line of text built outside a component): the player's
 * own city, or one looked up already. Else the id, until a screen looks it up.
 */
export function knownCityName(cityId: string): string {
  const place = currentMe()?.place;
  if (place && place.cityId === cityId) return place.cityName;
  return looked[cityId] ?? cityId;
}
const asking = new Map<string, Promise<void>>();

function lookUp(cityId: string): Promise<void> {
  let promise = asking.get(cityId);
  if (!promise) {
    promise = browserApi()
      .GET("/api/v1/places/{placeId}", { params: { path: { placeId: cityId } } })
      .then(({ data }) => {
        if (data) looked[cityId] = data.name;
      })
      .catch(() => {})
      .finally(() => asking.delete(cityId));
    asking.set(cityId, promise);
  }
  return promise;
}

/**
 * The name of a city for screens that show a `cityId`: from the player's own place, the reference data of
 * the six first cities, or else asked for once. Until it is known, the city id itself, which the six seed
 * cities never need.
 */
export function useCityName(cityId: string | undefined, seed: Record<string, string>): string {
  const meState = useMe();
  const place = meState.status === "ready" ? meState.me.place : null;
  const [, setFound] = useState(0);
  const known = cityId ? cityNameOf(cityId, { place, seed, looked }) : "";

  useEffect(() => {
    if (!cityId || known !== null) return;
    let current = true;
    void lookUp(cityId).then(() => {
      if (current) setFound((n) => n + 1);
    });
    return () => {
      current = false;
    };
  }, [cityId, known]);

  return known ?? cityId ?? "";
}

/** The place a match is, as the search found it. */
export type { Place };
