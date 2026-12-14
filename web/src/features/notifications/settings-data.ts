"use client";

import { useEffect, useSyncExternalStore } from "react";

import { browserApi, csrfHeaders } from "@/lib/api/browser";

import { withSetting, type NotificationSettings, type NotificationType } from "./push-support";

/*
 * Your notification settings, loaded once per account and shared by the settings sheet and the question
 * asked after you create or ask to join a game. `null` when they could not be loaded.
 */
let mine: { userId: string; settings: NotificationSettings | null } | undefined;
let loading: string | undefined;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

async function load(userId: string) {
  loading = userId;
  let settings: NotificationSettings | null = null;
  try {
    const { data } = await browserApi().GET("/api/v1/me/notification-settings");
    settings = data ?? null;
  } catch {
    settings = null;
  }
  if (loading !== userId) return;
  loading = undefined;
  mine = { userId, settings };
  emit();
}

/**
 * Your settings: undefined while they load, null when they could not be loaded. They are loaded the first
 * time they are `wanted`, and never without an account; what is already loaded shows either way.
 */
export function useNotificationSettings(
  userId: string | undefined,
  wanted = true,
): NotificationSettings | null | undefined {
  const settings = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => (userId && mine?.userId === userId ? mine.settings : undefined),
    () => undefined,
  );
  useEffect(() => {
    if (wanted && userId && mine?.userId !== userId && loading !== userId) void load(userId);
  }, [userId, wanted]);
  return settings;
}

/** Loads the settings again, after they could not be loaded. */
export function reloadNotificationSettings(userId: string) {
  if (loading !== userId) void load(userId);
}

/** Saves wait for each other, so two quick taps arrive in the order they were made. */
let saves: Promise<unknown> = Promise.resolve();

/**
 * Turns email or push on or off for one type, showing it at once. If saving fails, that switch goes back,
 * unless it was changed again since, and this returns false.
 */
export async function saveSetting(
  type: NotificationType,
  channel: "email" | "push",
  on: boolean,
): Promise<boolean> {
  if (!mine?.settings) return false;
  const userId = mine.userId;
  mine = { userId, settings: withSetting(mine.settings, type, channel, on) };
  emit();

  const save = saves.then(async () => {
    const item = mine?.userId === userId ? mine.settings?.items.find((one) => one.type === type) : undefined;
    if (!item) return false;
    const api = browserApi();
    const { data } = await api.PATCH("/api/v1/me/notification-settings", {
      body: { items: [item] },
      headers: await csrfHeaders(api),
    });
    return !!data;
  });
  saves = save.catch(() => false);
  const saved = await save.catch(() => false);
  if (saved) return true;

  const now = mine?.userId === userId ? mine.settings : null;
  if (now?.items.find((one) => one.type === type)?.[channel] === on) {
    mine = { userId, settings: withSetting(now, type, channel, !on) };
    emit();
  }
  return false;
}
