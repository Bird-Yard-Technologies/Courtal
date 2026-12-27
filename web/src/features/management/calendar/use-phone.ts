import { useSyncExternalStore } from "react";

/** As in the calendar's styles: narrower than this, there is room for one court. */
const PHONE = "(max-width: 639.98px)";

function subscribe(changed: () => void) {
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

/** Whether the window is as narrow as a phone (COURTAL-245). */
export function usePhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
}
