"use client";

import { useEffect } from "react";

import { openSheet, topSheet } from "@/components/sheet";
import { useMe } from "@/lib/me";

import { keepPushSignUp } from "./push";
import { OPEN_SHEET_MESSAGE } from "./push-support";

/** The sheets a notification may open: a game or its chat by the game's id, or a group (COURTAL-177). */
const SHEET = /^(game|chat|group):[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/**
 * What ties push to the open app (COURTAL-80), mounted with the tabs:
 * - a tap on a notification opens its game, chat or group here, on top of the page you are on, when the service
 *   worker finds this page open (service-worker.ts);
 * - when the app opens, the backend hears again about the push sign-up this browser already has.
 */
export function PushLinks() {
  const meState = useMe();
  const userId = meState.status === "ready" ? meState.me.id : undefined;

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    function onMessage(event: MessageEvent) {
      const data = event.data as { type?: unknown; sheet?: unknown } | null;
      if (data?.type !== OPEN_SHEET_MESSAGE || typeof data.sheet !== "string" || !SHEET.test(data.sheet))
        return;
      if (topSheet() !== data.sheet) openSheet(data.sheet);
    }
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (userId) void keepPushSignUp();
  }, [userId]);

  return null;
}
