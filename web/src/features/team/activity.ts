import { browserApi } from "@/lib/api/browser";
import type { ApiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

export type TeamActivity = components["schemas"]["TeamActivity"];
export type ActivityDay = components["schemas"]["ActivityDay"];

/**
 * The team dashboard's numbers (COURTAL-258):
 * - ready: the numbers;
 * - forbidden: the signed-in person is not on the team (403);
 * - failed: the API could not be reached or answered something else.
 */
export type ActivityResult = { status: "ready"; activity: TeamActivity } | { status: "forbidden" | "failed" };

/** Asks the backend for the numbers. Never throws. */
export async function loadActivity(api: ApiClient = browserApi()): Promise<ActivityResult> {
  try {
    const { data, response } = await api.GET("/api/v1/management/activity");
    if (data) return { status: "ready", activity: data };
    return { status: response.status === 403 ? "forbidden" : "failed" };
  } catch {
    return { status: "failed" };
  }
}

/** One bar of a chart: a day's number, and its height as a share of the highest bar. */
export type Bar = { day: string; value: number; share: number; today: boolean };

/** The finished days, then today so far, oldest first. */
export function bars(activity: TeamActivity, pick: (day: ActivityDay) => number): Bar[] {
  const all = [
    ...activity.days.map((day) => ({ day: day.day, value: pick(day), today: false })),
    { day: activity.today.day, value: pick(activity.today), today: true },
  ];
  const highest = Math.max(1, ...all.map((bar) => bar.value));
  return all.map((bar) => ({ ...bar, share: bar.value / highest }));
}

/** The highest bar, the latest one when several are as high; for the chart's summary. */
export function peak(list: Bar[]): Bar | undefined {
  return list.reduce<Bar | undefined>(
    (best, bar) => (!best || bar.value >= best.value ? bar : best),
    undefined,
  );
}

/** How often the numbers refresh while the page is open and visible. */
export const REFRESH_MS = 60_000;
