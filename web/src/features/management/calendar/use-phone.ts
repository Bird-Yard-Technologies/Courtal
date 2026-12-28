import { useSyncExternalStore } from "react";

/** As in the calendar's styles: narrower than this, there is room for one court. */
const PHONE = "(max-width: 639.98px)";
/** And lower than this, as a phone held sideways, for little above the courts. */
const SMALL = `${PHONE}, (max-height: 539.98px)`;

function useQuery(text: string): boolean {
  return useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia(text);
      query.addEventListener("change", changed);
      return () => query.removeEventListener("change", changed);
    },
    () => window.matchMedia(text).matches,
    () => false,
  );
}

/** Whether the window is as narrow as a phone (COURTAL-245). */
export const usePhone = () => useQuery(PHONE);

/** Whether it is a phone, also held sideways (COURTAL-413). */
export const useSmallScreen = () => useQuery(SMALL);
