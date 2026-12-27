"use client";

import { useSyncExternalStore } from "react";

import { browserApi } from "@/lib/api/browser";
import type { components } from "@/lib/api/schema";
import { must, useLoaded } from "@/lib/use-loaded";

export type MyWhatsApp = components["schemas"]["MyWhatsApp"];

/* Goes up when the link may have changed, so the Profile row and the sheet ask again together. */
let version = 0;
const listeners = new Set<() => void>();

export function whatsAppChanged() {
  version += 1;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether my WhatsApp is linked; null when it could not be loaded. The number is never in the answer. */
export function useMyWhatsApp(enabled: boolean): MyWhatsApp | null | undefined {
  const now = useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  );
  return useLoaded(
    enabled ? "whatsapp" : null,
    async () => must((await browserApi().GET("/api/v1/me/whatsapp")).data),
    now,
  );
}
