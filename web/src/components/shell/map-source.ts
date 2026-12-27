import { useSyncExternalStore } from "react";

/*
 * Where the map behind the page comes from, so the page can credit it (COURTAL-260): our own drawing, from
 * OpenStreetMap's data, or OpenFreeMap's tiles, which also need OpenMapTiles' credit. Null until a map is shown.
 */

export type MapSource = "drawing" | "tiles";

let current: MapSource | null = null;
const listeners = new Set<() => void>();

export function setMapSource(source: MapSource | null) {
  if (source === current) return;
  current = source;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Where the map now shown comes from. */
export function useMapSource(): MapSource | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}
