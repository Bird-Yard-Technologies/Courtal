"use client";

import { useSyncExternalStore } from "react";

import { browserApi } from "@/lib/api/browser";
import type { components } from "@/lib/api/schema";
import { must, useLoaded } from "@/lib/use-loaded";

export type Voice = components["schemas"]["VoiceAssistant"];

/** `?sheet=assistant` */
export const ASSISTANT_SHEET = "assistant";

/* Goes up after each conversation, so the time left is asked again. */
let version = 0;
const listeners = new Set<() => void>();

export function voiceChanged() {
  version += 1;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether this account has the assistant, and for how long; null when it could not be loaded. */
export function useVoice(enabled: boolean): Voice | null | undefined {
  const now = useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  );
  return useLoaded(
    enabled ? "voice" : null,
    async () => must((await browserApi().GET("/api/v1/me/voice")).data),
    now,
  );
}

/* The player agreed that their voice goes to OpenAI: from then on, a tap on the button starts at once. */
const AGREED_KEY = "courtal.assistant.agreed";

export function hasAgreed(): boolean {
  try {
    return localStorage.getItem(AGREED_KEY) === "yes";
  } catch {
    return false;
  }
}

export function agree() {
  try {
    localStorage.setItem(AGREED_KEY, "yes");
  } catch {
    // Asked again next time.
  }
}

/* Set by a tap on the button and taken by the sheet: a reload with the sheet in its address starts nothing. */
let tapped = false;

export function startWhenOpen() {
  tapped = hasAgreed();
}

export function takeStart(): boolean {
  const start = tapped;
  tapped = false;
  return start;
}
