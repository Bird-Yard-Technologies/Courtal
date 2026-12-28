"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { browserApi, csrfHeaders } from "@/lib/api/browser";
import type { ApiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

import { lookAtVenueAgain } from "../venue";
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
export type BlockSeriesInput = Schemas["BlockSeriesInput"];
export type BlockTime = Schemas["BlockTime"];
export type PaidWith = Schemas["PaidWith"];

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
  | { status: "taken" | "changed" | "court-gone" | "failed" };

type Problem = { type?: string; errors?: { field: string }[] };

export async function outcomeOf<T>(
  call: () => Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<Outcome<T>> {
  try {
    const { data, error, response } = await call();
    if (response.ok) return { status: "done", value: data as T };
    const problem = (error ?? {}) as Problem;
    if (problem.type?.endsWith("/slot-taken")) return { status: "taken" };
    if (response.status === 403) lookAtVenueAgain();
    if (problem.type?.endsWith("/court-not-found")) {
      lookAtVenueAgain();
      return { status: "court-gone" };
    }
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
/** A booking as it is now, also on a day that is not on the screen or cancelled. Null when it could not be loaded. */
export async function loadBooking(id: string, api: ApiClient = browserApi()): Promise<CourtBooking | null> {
  try {
    const { data } = await api.GET("/api/v1/management/bookings/{bookingId}", {
      params: { path: { bookingId: id } },
    });
    return data ?? null;
  } catch {
    return null;
  }
}

export function changeBooking(id: string, body: BookingPatch, api: ApiClient = browserApi()) {
  return outcomeOf<CourtBooking>(async () =>
    api.PATCH("/api/v1/management/bookings/{bookingId}", {
      params: { path: { bookingId: id } },
      body,
      headers: await csrfHeaders(api),
    }),
  );
}

/** "Încasat", in cash or by card. */
export function markPaid({ id, version }: CourtBooking, paidWith: PaidWith, api: ApiClient = browserApi()) {
  return changeBooking(id, { version, paidWith }, api);
}

/** The player has back what was collected above the price, or all of it for a cancelled booking (COURTAL-349). */
export function gaveBack(
  { id, version }: CourtBooking,
  /** `same`: each part the way it came. */
  how: "cash" | "card" | "same",
  api: ApiClient = browserApi(),
) {
  return changeBooking(
    id,
    { version, gaveBack: true, ...(how === "same" ? {} : { gaveBackWith: how }) },
    api,
  );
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

/** The same with the next weeks that were cancelled together with it, but for those taken now (COURTAL-406). */
export function restoreFollowing({ id, version }: CourtBooking, api: ApiClient = browserApi()) {
  return outcomeOf<components["schemas"]["RestoredBookings"]>(async () =>
    api.POST("/api/v1/management/bookings/{bookingId}/restore-following", {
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

/** Which times of a repeating block are free (COURTAL-333). Nothing is saved. */
export function checkBlockSeries(body: BlockSeriesInput, api: ApiClient = browserApi()) {
  return outcomeOf<Schemas["BlockTimes"]>(async () =>
    api.POST("/api/v1/management/blocks/series/check", { body, headers: await csrfHeaders(api) }),
  );
}

/** Blocks every time that is free, and says which were not. */
export function addBlockSeries(body: BlockSeriesInput, api: ApiClient = browserApi()) {
  return outcomeOf<Schemas["SavedBlockSeries"]>(async () =>
    api.POST("/api/v1/management/blocks/series", { body, headers: await csrfHeaders(api) }),
  );
}

/** "Deblochează". `following`: the rest of its series from then on too, on all its courts. */
export function removeBlock({ id }: CourtBlock, following = false, api: ApiClient = browserApi()) {
  return outcomeOf<unknown>(async () =>
    api.DELETE("/api/v1/management/blocks/{blockId}", {
      params: { path: { blockId: id }, ...(following && { query: { following } }) },
      headers: await csrfHeaders(api),
    }),
  );
}

/** How many bookings the search shows at first, how many more each time, and the most the API gives. */
export const FOUND = 10;
export const FOUND_MORE = 20;
export const FOUND_MOST = 100;

/**
 * The bookings with a part of a name or a phone number, those that have not ended first. Null when they could
 * not be asked for. The text goes in the body: it can be a phone number. `more`: there are others.
 */
export async function findBookings(
  text: string,
  api: ApiClient = browserApi(),
  limit = FOUND,
): Promise<{ items: CourtBooking[]; more: boolean } | null> {
  try {
    const { data } = await api.POST("/api/v1/management/bookings/search", {
      params: { query: { limit } },
      body: { text },
      headers: await csrfHeaders(api),
    });
    return data ? { items: data.items, more: data.nextCursor !== null } : null;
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

/** What is on the courts on up to 7 days, or null when it could not be asked for. */
export async function loadDays(from: string, to: string): Promise<Schedule | null> {
  try {
    const { data, response } = await browserApi().GET("/api/v1/management/schedule", {
      params: { query: { from, to } },
    });
    // The access was taken away: the customers' names do not stay on screen.
    if (response.status === 403) lookAtVenueAgain();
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
