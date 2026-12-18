import { describe, expect, it } from "vitest";

import { createApiClient } from "@/lib/api/client";

import { bars, loadActivity, peak, type TeamActivity } from "./activity";

const ACTIVITY: TeamActivity = {
  activeNow: 2,
  today: { day: "2026-12-18", activeUsers: 4, newUsers: 1 },
  activeLast7Days: 9,
  activeLast30Days: 12,
  days: [
    { day: "2026-12-16", activeUsers: 8, newUsers: 0 },
    { day: "2026-12-17", activeUsers: 8, newUsers: 3 },
  ],
};

const answer = (status: number, body: unknown) =>
  createApiClient(
    "http://api.test",
    async () =>
      new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  );

describe("loadActivity", () => {
  it("gives the numbers to the team", async () => {
    expect(await loadActivity(answer(200, ACTIVITY))).toEqual({ status: "ready", activity: ACTIVITY });
  });

  it("tells anyone else the page is not theirs", async () => {
    expect(await loadActivity(answer(403, { type: "https://courtal.app/problems/forbidden" }))).toEqual({
      status: "forbidden",
    });
  });

  it("fails on any other answer, or none", async () => {
    expect(await loadActivity(answer(500, {}))).toEqual({ status: "failed" });
    const offline = createApiClient("http://api.test", async () => {
      throw new TypeError("offline");
    });
    expect(await loadActivity(offline)).toEqual({ status: "failed" });
  });
});

describe("bars", () => {
  it("puts the finished days first and today last, each as a share of the highest", () => {
    expect(bars(ACTIVITY, (day) => day.activeUsers)).toEqual([
      { day: "2026-12-16", value: 8, share: 1, today: false },
      { day: "2026-12-17", value: 8, share: 1, today: false },
      { day: "2026-12-18", value: 4, share: 0.5, today: true },
    ]);
  });

  it("draws no bar higher than the chart when every day is 0", () => {
    const empty = { ...ACTIVITY, today: { ...ACTIVITY.today, newUsers: 0 }, days: [] };
    expect(bars(empty, (day) => day.newUsers)).toEqual([
      { day: "2026-12-18", value: 0, share: 0, today: true },
    ]);
  });
});

describe("peak", () => {
  it("is the highest bar, the latest of equals", () => {
    expect(peak(bars(ACTIVITY, (day) => day.activeUsers))?.day).toBe("2026-12-17");
    expect(peak([])).toBeUndefined();
  });
});
