"use client";

import { createContext, useContext } from "react";

import type { ManagedVenue } from "./venue";

export const VenueContext = createContext<ManagedVenue | null>(null);

/** The signed-in person's venue. Every page inside the frame has one (VenueGate.tsx). */
export function useVenue(): ManagedVenue {
  const venue = useContext(VenueContext);
  if (!venue) throw new Error("The venue needs a VenueGate above.");
  return venue;
}
