"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { format, type Messages } from "@/i18n";
import { browserApi, csrfHeaders } from "@/lib/api/browser";
import type { components } from "@/lib/api/schema";
import type { Language } from "@/lib/language";
import { useLoadVersion } from "@/lib/load-again";

import { plural } from "../games/card";

export type Group = components["schemas"]["Group"];
export type GroupSummary = components["schemas"]["GroupSummary"];
export type GroupMembers = components["schemas"]["GroupMembers"];
export type GroupMember = components["schemas"]["GroupMember"];
export type GroupJoinRequest = components["schemas"]["GroupJoinRequest"];

type Texts = Messages["groups"];

/** The longest group name the API takes. */
export const MAX_GROUP_NAME = 60;

/** "1 member", "8 members"; in Romanian also "20 de membri". */
export function membersLine(count: number, t: Texts, language: Language): string {
  return plural(count, { one: t.membersOne, other: t.membersOther, many: t.membersMany }, language);
}

/** A group's line on the Games tab: "Volleyball, 8 members". */
export function groupLine(group: GroupSummary, sport: string, t: Texts, language: Language): string {
  return format(t.line, { sport, members: membersLine(group.memberCount, t, language) });
}

/*
 * A counter that goes up when a group changes here (made, edited, deleted, left, someone accepted or
 * removed), so "Your groups" loads again, as `myGamesChanged` does for games.
 */
let version = 0;
const listeners = new Set<() => void>();

export function groupsChanged() {
  version += 1;
  for (const listener of listeners) listener();
}

function useGroupsVersion(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
    () => 0,
  );
}

/** "Your groups": undefined while loading, null when they could not be loaded. */
export function useMyGroups(enabled: boolean): GroupSummary[] | null | undefined {
  const changed = useGroupsVersion() + useLoadVersion();
  const [loaded, setLoaded] = useState<{ version: number; groups: GroupSummary[] | null }>();
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    browserApi()
      .GET("/api/v1/me/groups")
      .then(({ data }) => current && setLoaded({ version: changed, groups: data ?? null }))
      .catch(() => current && setLoaded((was) => (was?.groups ? was : { version: changed, groups: null })));
    return () => {
      current = false;
    };
  }, [enabled, changed]);
  // What was loaded stays on the page until the new list arrives.
  return loaded?.groups;
}

/** A call that changes something: true when it worked. */
export async function act(
  call: (
    api: ReturnType<typeof browserApi>,
    headers: Record<string, string>,
  ) => Promise<{ response: Response }>,
): Promise<boolean> {
  try {
    const api = browserApi();
    const { response } = await call(api, await csrfHeaders(api));
    if (response.ok) groupsChanged();
    return response.ok;
  } catch {
    return false;
  }
}
