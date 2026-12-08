"use client";

import { useEffect } from "react";

/**
 * Marks the page with data-hydrated once React has taken it over, so the Playwright tests wait for that
 * before they tap. A tap that lands while the page is still hydrating can be lost in WebKit.
 */
export function HydrationMark() {
  useEffect(() => {
    document.documentElement.dataset.hydrated = "";
  }, []);
  return null;
}
