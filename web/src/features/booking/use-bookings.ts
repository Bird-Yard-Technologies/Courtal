"use client";

import { useSyncExternalStore } from "react";

import { browserApi } from "@/lib/api/browser";
import { must, useLoaded } from "@/lib/use-loaded";

import type { CourtAlert, MyCourtBooking } from "./booking";

/*
 * A counter that goes up when I book, move or cancel a court here, or wait for one, so every list and sheet with my bookings loads
 * them again. What is on the page stays there until the new answer arrives.
 */
let version = 0;
const listeners = new Set<() => void>();
/** Bookings already seen, so their sheet opens without waiting. */
const known = new Map<string, MyCourtBooking>();

export function bookingsChanged(booking?: MyCourtBooking) {
  if (booking) known.set(booking.id, booking);
  version += 1;
  for (const listener of listeners) listener();
}

function useBookingsVersion(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
    () => 0,
  );
}

/** One of my bookings; `null` when it could not be loaded. */
export function useBooking(id: string | undefined): MyCourtBooking | null | undefined {
  const loaded = useLoaded(
    id ?? null,
    async () => {
      const { data } = await browserApi().GET("/api/v1/me/court-bookings/{bookingId}", {
        params: { path: { bookingId: id! } },
      });
      known.set(id!, must(data));
      return must(data);
    },
    useBookingsVersion(),
  );
  // The newest one seen, also while it is on its way again after a change here.
  return id ? (known.get(id) ?? loaded) : undefined;
}

/** The taken times I wait for (COURTAL-399), soonest first. Empty when they could not be loaded. */
export function useCourtAlerts(enabled: boolean): CourtAlert[] {
  const loaded = useLoaded(
    enabled ? "alerts" : null,
    async () => {
      const { data } = await browserApi().GET("/api/v1/me/court-alerts");
      return must(data);
    },
    useBookingsVersion(),
  );
  return loaded ?? [];
}

/** My coming bookings, soonest first. Empty when they could not be loaded: the games still show. */
export function useComingBookings(enabled: boolean): MyCourtBooking[] {
  const loaded = useLoaded(
    enabled ? "coming" : null,
    async () => {
      const { data } = await browserApi().GET("/api/v1/me/court-bookings", {
        params: { query: { when: "upcoming", limit: 100 } },
      });
      const { items } = must(data);
      for (const booking of items) known.set(booking.id, booking);
      return items;
    },
    useBookingsVersion(),
  );
  return loaded ?? [];
}
