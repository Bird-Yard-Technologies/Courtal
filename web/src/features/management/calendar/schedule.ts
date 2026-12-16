"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { browserApi, csrfHeaders } from "@/lib/api/browser";
import type { ApiClient } from "@/lib/api/client";

import type { CourtBlock, CourtBooking, Schedule } from "./day";

/** How often an open calendar asks again, so WhatsApp bookings appear by themselves. */
export const POLL_MS = 30_000;

/**
 * How a change went:
 * - done;
 * - changed: someone else changed or removed it meanwhile, so nothing was saved: load the day again;
 * - failed: it could not be saved; try again.
 */
export type Outcome<T> = { status: "done"; value: T } | { status: "changed" | "failed" };

async function outcomeOf<T>(call: () => Promise<{ data?: T; response: Response }>): Promise<Outcome<T>> {
  try {
    const { data, response } = await call();
    if (response.ok) return { status: "done", value: data as T };
    return { status: response.status === 409 || response.status === 404 ? "changed" : "failed" };
  } catch {
    return { status: "failed" };
  }
}

/** "Am încasat". */
export function markPaid({ id, version }: CourtBooking, api: ApiClient = browserApi()) {
  return outcomeOf<CourtBooking>(async () =>
    api.PATCH("/api/v1/management/bookings/{bookingId}", {
      params: { path: { bookingId: id } },
      body: { version, paid: true },
      headers: await csrfHeaders(api),
    }),
  );
}

export function cancelBooking({ id, version }: CourtBooking, api: ApiClient = browserApi()) {
  return outcomeOf<CourtBooking>(async () =>
    api.POST("/api/v1/management/bookings/{bookingId}/cancel", {
      params: { path: { bookingId: id } },
      body: { version },
      headers: await csrfHeaders(api),
    }),
  );
}

/** "Deblochează". */
export function removeBlock({ id }: CourtBlock, api: ApiClient = browserApi()) {
  return outcomeOf<unknown>(async () =>
    api.DELETE("/api/v1/management/blocks/{blockId}", {
      params: { path: { blockId: id } },
      headers: await csrfHeaders(api),
    }),
  );
}

async function loadDay(date: string): Promise<Schedule | null> {
  try {
    const { data } = await browserApi().GET("/api/v1/management/schedule", {
      params: { query: { from: date, to: date } },
    });
    return data ?? null;
  } catch {
    return null;
  }
}

type Loaded = { date: string; schedule?: Schedule; failed: boolean };

/**
 * What is on the courts on a day, asked for again every 30 seconds while the page is looked at and as soon
 * as it is looked at again.
 * - `schedule` is undefined until the day arrives;
 * - `failed`: the last try got no answer. What there was stays;
 * - `change` shows a saved change at once. An answer still on its way is from before it, so it is dropped.
 */
export function useDay(date: string) {
  const [loaded, setLoaded] = useState<Loaded>({ date, failed: false });
  const turn = useRef(0);

  const reload = useCallback(async () => {
    turn.current += 1;
    const mine = turn.current;
    const schedule = await loadDay(date);
    if (mine !== turn.current) return;
    setLoaded((before) => ({
      date,
      schedule: schedule ?? (before.date === date ? before.schedule : undefined),
      failed: !schedule,
    }));
  }, [date]);

  useEffect(() => {
    const look = () => {
      if (document.visibilityState === "visible") void reload();
    };
    void reload();
    const timer = setInterval(look, POLL_MS);
    document.addEventListener("visibilitychange", look);
    return () => {
      turn.current += 1;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [reload]);

  const change = useCallback((edit: (schedule: Schedule) => Schedule) => {
    turn.current += 1;
    setLoaded((before) => (before.schedule ? { ...before, schedule: edit(before.schedule) } : before));
  }, []);

  const current = loaded.date === date;
  return {
    schedule: current ? loaded.schedule : undefined,
    failed: current && loaded.failed,
    reload,
    change,
  };
}
