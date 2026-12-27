"use client";

import { createContext, useContext } from "react";

import type { ManagedVenue } from "./venue";

type Venue = { venue: ManagedVenue; change: (edit: (venue: ManagedVenue) => ManagedVenue) => void };

export const VenueContext = createContext<Venue | null>(null);

/** The signed-in person's venue. Every page inside the frame has one (VenueGate.tsx). */
export function useVenue(): ManagedVenue {
  return useVenueContext().venue;
}

/** Changes the venue every page has, after a setting was saved, so the calendar shows it without a reload. */
export function useChangeVenue(): Venue["change"] {
  return useVenueContext().change;
}

function useVenueContext(): Venue {
  const context = useContext(VenueContext);
  if (!context) throw new Error("The venue needs a VenueGate above.");
  return context;
}
