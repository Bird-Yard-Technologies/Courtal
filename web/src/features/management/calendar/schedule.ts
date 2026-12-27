"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { browserApi, csrfHeaders } from "@/lib/api/browser";
import type { ApiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

import type { CourtBlock, CourtBooking, CourtMember, PlayerChange, Schedule } from "./day";

/** How often an open calendar asks again, so WhatsApp bookings appear by themselves. */
export const POLL_MS = 30_000;

type Schemas = components["schemas"];
export type BookingInput = Schemas["CourtBookingInput"];
export type BookingPatch = Schemas["CourtBookingPatch"];
export type WeeklyInput = Schemas["WeeklyBookingsInput"];
export type WeeksCheck = Schemas["BookingWeeksCheck"];
export type BookingWeek = Schemas["BookingWeek"];
export type BlockInput = Schemas["CourtBlockInput"];
export type BlockPatch = Schemas["CourtBlockPatch"];

/**
 * How a change went:
 * - done;
 * - taken: the court has a booking or a blocked time then;
 * - invalid: the fields the API turned down, such as `customerPhone`;
 * - changed: someone else changed or removed it meanwhile, so nothing was saved: load the day again;
 * - failed: it could not be saved; try again.
 */
export type Outcome<T> =
  | { status: "done"; value: T }
  | { status: "invalid"; fields: string[] }
  | { status: "taken" | "changed" | "failed" };

type Problem = { type?: string; errors?: { field: string }[] };

export async function outcomeOf<T>(
  call: () => Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<Outcome<T>> {
  try {
    const { data, error, response } = await call();
    if (response.ok) return { status: "done", value: data as T };
    const problem = (error ?? {}) as Problem;
    if (problem.type?.endsWith("/slot-taken")) return { status: "taken" };
    if (response.status === 400) {
      return { status: "invalid", fields: (problem.errors ?? []).map(({ field }) => field) };
    }
    return { status: response.status === 409 || response.status === 404 ? "changed" : "failed" };
  } catch {
    return { status: "failed" };
  }
}

export function addBooking(body: BookingInput, api: ApiClient = browserApi()) {
  return outcomeOf<CourtBooking>(async () =>
    api.POST("/api/v1/management/bookings", { body, headers: await csrfHeaders(api) }),
  );
}

/** Which weeks of a booking that repeats are free (COURTAL-249). Nothing is saved. */
export function checkWeeks(body: WeeksCheck, api: ApiClient = browserApi()) {
  return outcomeOf<Schemas["BookingWeeks"]>(async () =>
    api.POST("/api/v1/management/bookings/weeks", { body, headers: await csrfHeaders(api) }),
  );
}

/** Saves a booking for every week but those in `skip`. */
export function addWeekly(body: WeeklyInput, api: ApiClient = browserApi()) {
  return outcomeOf<Schemas["WeeklyBookings"]>(async () =>
    api.POST("/api/v1/management/bookings/weekly", { body, headers: await csrfHeaders(api) }),
  );
}

/** Sends the `version` and only what changes. */
export function changeBooking(id: string, body: BookingPatch, api: ApiClient = browserApi()) {
  return outcomeOf<CourtBooking>(async () =>
    api.PATCH("/api/v1/management/bookings/{bookingId}", {
      params: { path: { bookingId: id } },
      body,
      headers: await csrfHeaders(api),
    }),
  );
}

/** "Am încasat". */
export function markPaid({ id, version }: CourtBooking, api: ApiClient = browserApi()) {
  return changeBooking(id, { version, paid: true }, api);
}

/** `following`: the next weeks of a booking that repeats too. */
export function cancelBooking(
  { id, version }: CourtBooking,
  following = false,
  api: ApiClient = browserApi(),
) {
  return outcomeOf<CourtBooking>(async () =>
    api.POST("/api/v1/management/bookings/{bookingId}/cancel", {
      params: { path: { bookingId: id } },
      body: following ? { version, following } : { version },
      headers: await csrfHeaders(api),
    }),
  );
}

/** Brings a cancelled booking back, while its time is free (COURTAL-332). */
export function restoreBooking({ id, version }: CourtBooking, api: ApiClient = browserApi()) {
  return outcomeOf<CourtBooking>(async () =>
    api.POST("/api/v1/management/bookings/{bookingId}/restore", {
      params: { path: { bookingId: id } },
      body: { version },
      headers: await csrfHeaders(api),
    }),
  );
}

/** Someone saw what players did, so nobody at the venue is told again. */
export function changesSeen(changes: PlayerChange[], api: ApiClient = browserApi()) {
  return outcomeOf<unknown>(async () =>
    api.POST("/api/v1/management/player-changes/seen", {
      body: { changes: changes.map(({ booking, at }) => ({ bookingId: booking.id, at })) },
      headers: await csrfHeaders(api),
    }),
  );
}

/** The staff told the player themselves (COURTAL-334). */
export function playerCalled(bookingId: string, api: ApiClient = browserApi()) {
  return outcomeOf<unknown>(async () =>
    api.POST("/api/v1/management/bookings/{bookingId}/called", {
      params: { path: { bookingId } },
      headers: await csrfHeaders(api),
    }),
  );
}

export function addBlock(body: BlockInput, api: ApiClient = browserApi()) {
  return outcomeOf<CourtBlock>(async () =>
    api.POST("/api/v1/management/blocks", { body, headers: await csrfHeaders(api) }),
  );
}

export function changeBlock(id: string, body: BlockPatch, api: ApiClient = browserApi()) {
  return outcomeOf<CourtBlock>(async () =>
    api.PATCH("/api/v1/management/blocks/{blockId}", {
      params: { path: { blockId: id } },
      body,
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

/** How many bookings the search shows. A longer name or number finds fewer. */
const FOUND = 10;

/**
 * The bookings with a part of a name or a phone number, those that have not ended first. Null when they could
 * not be asked for. The text goes in the body: it can be a phone number.
 */
export async function findBookings(
  text: string,
  api: ApiClient = browserApi(),
): Promise<CourtBooking[] | null> {
  try {
    const { data } = await api.POST("/api/v1/management/bookings/search", {
      params: { query: { limit: FOUND } },
      body: { text },
      headers: await csrfHeaders(api),
    });
    return data?.items ?? null;
  } catch {
    return null;
  }
}

/** The venue's members, for the price of a booking. None when they could not be loaded: the full price shows. */
export async function loadMembers(api: ApiClient = browserApi()): Promise<CourtMember[]> {
  try {
    const { data } = await api.GET("/api/v1/management/members");
    return data?.members ?? [];
  } catch {
    return [];
  }
}

async function loadDays(from: string, to: string): Promise<Schedule | null> {
  try {
    const { data } = await browserApi().GET("/api/v1/management/schedule", {
      params: { query: { from, to } },
    });
    return data ?? null;
  } catch {
    return null;
  }
}

type Loaded = { range: string; schedule?: Schedule; failed: boolean };

/**
 * What is on the courts from one day to another, asked for again every 30 seconds while the page is looked
 * at and as soon as it is looked at again.
 * - `schedule` is undefined until the days arrive;
 * - `failed`: the last try got no answer. What there was stays;
 * - `change` shows a saved change at once. An answer still on its way is from before it, so it is dropped.
 */
export function useSchedule(from: string, to: string) {
  const range = `${from}/${to}`;
  const [loaded, setLoaded] = useState<Loaded>({ range, failed: false });
  const turn = useRef(0);

  const reload = useCallback(async () => {
    turn.current += 1;
    const mine = turn.current;
    const schedule = await loadDays(from, to);
    if (mine !== turn.current) return;
    setLoaded((before) => ({
      range: `${from}/${to}`,
      schedule: schedule ?? (before.range === `${from}/${to}` ? before.schedule : undefined),
      failed: !schedule,
    }));
  }, [from, to]);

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

  const current = loaded.range === range;
  return {
    schedule: current ? loaded.schedule : undefined,
    failed: current && loaded.failed,
    reload,
    change,
  };
}
