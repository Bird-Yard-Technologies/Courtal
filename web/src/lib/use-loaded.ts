"use client";

import { useEffect, useState } from "react";

import { useLoadVersion } from "./load-again";

/**
 * Something loaded from the API once per key: undefined while loading, null when it could not be loaded.
 * - A null key loads nothing.
 * - A new `version`, "Try again" or the connection coming back load it again and keep showing what there is
 *   meanwhile; if that fails, what there is stays.
 */
export function useLoaded<T>(key: string | null, load: () => Promise<T>, version = 0): T | null | undefined {
  const again = useLoadVersion();
  const [loaded, setLoaded] = useState<{ key: string; again: number; value: T | null }>();
  useEffect(() => {
    if (!key) return;
    let current = true;
    load()
      .then((value) => current && setLoaded({ key, again, value }))
      .catch(
        () =>
          current &&
          setLoaded((before) =>
            before?.key === key && before.value !== null ? before : { key, again, value: null },
          ),
      );
    return () => {
      current = false;
    };
    // The key and the versions stand for everything the load depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version, again]);
  if (!key || loaded?.key !== key) return undefined;
  // It failed, and is on its way again.
  return loaded.value === null && loaded.again !== again ? undefined : loaded.value;
}

/** The answer's data, or an error for `useLoaded` when there is none. */
export function must<T>(data: T | undefined): T {
  if (data === undefined) throw new Error("not loaded");
  return data;
}
