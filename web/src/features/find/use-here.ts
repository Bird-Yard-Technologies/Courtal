"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { locatePlace } from "@/features/place/place-api";

import type { Here } from "./form";
import { askLocation } from "./location";

/** Asks the device where it is and finds its city, which keeps nothing (decision D7). Null without either. */
async function findHere(): Promise<Here | null> {
  const near = await askLocation();
  const found = near && (await locatePlace(near));
  return near && found && found.ok ? { near, cityId: found.place.cityId } : null;
}

/**
 * Where the player is now, asked for each time the sheet opens (`open`).
 * - `here` is undefined until the device answers, then null when it is not known: refused, blocked, too
 *   slow, or outside Romania;
 * - `known` waits for that answer, for sending a request while it is still on its way;
 * - `set` is for a place the player found with "Use my location".
 */
export function useHere(open: boolean) {
  const [here, setHere] = useState<Here | null>();
  const latest = useRef<Promise<Here | null>>(Promise.resolve(null));

  useEffect(() => {
    if (!open) return;
    const mine = findHere();
    latest.current = mine;
    void mine.then((found) => {
      if (latest.current === mine) setHere(found);
    });
  }, [open]);

  const set = useCallback((found: Here) => {
    latest.current = Promise.resolve(found);
    setHere(found);
  }, []);
  const known = useCallback(() => latest.current, []);

  return { here, known, set };
}
