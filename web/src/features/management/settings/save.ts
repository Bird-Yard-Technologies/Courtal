import { browserApi, csrfHeaders } from "@/lib/api/browser";
import type { ApiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

import { outcomeOf, type Outcome } from "../calendar/schedule";
import type { Court, CourtInput } from "./courts";

type Schemas = components["schemas"];

export function addCourt(body: CourtInput, api: ApiClient = browserApi()) {
  return outcomeOf<Court>(async () =>
    api.POST("/api/v1/management/courts", { body, headers: await csrfHeaders(api) }),
  );
}

export function saveCourt(courtId: string, body: CourtInput, api: ApiClient = browserApi()) {
  return outcomeOf<Schemas["ManagedCourtSaved"]>(async () =>
    api.PUT("/api/v1/management/courts/{courtId}", {
      params: { path: { courtId } },
      body,
      headers: await csrfHeaders(api),
    }),
  );
}

export function saveOrder(courtIds: string[], api: ApiClient = browserApi()) {
  return outcomeOf<Schemas["CourtOrder"]>(async () =>
    api.PUT("/api/v1/management/court-order", { body: { courtIds }, headers: await csrfHeaders(api) }),
  );
}

/** Takes a court out. `coming`: the bookings that have not ended and are in the way. */
export async function removeCourt(
  courtId: string,
  api: ApiClient = browserApi(),
): Promise<Outcome<unknown> | { status: "coming"; coming: Schemas["BookingsOutside"] }> {
  let coming: Schemas["BookingsOutside"] = { count: 0, bookings: [] };
  const outcome = await outcomeOf<unknown>(async () => {
    const answer = await api.DELETE("/api/v1/management/courts/{courtId}", {
      params: { path: { courtId } },
      headers: await csrfHeaders(api),
    });
    if (answer.response.status === 409) {
      const refused = answer.error as Schemas["CourtHasBookingsProblem"] | undefined;
      coming = { count: refused?.bookingCount ?? 0, bookings: refused?.bookings ?? [] };
    }
    return answer;
  });
  return coming.count > 0 ? { status: "coming", coming } : outcome;
}

/** The venue's own hours; a court with hours of its own keeps them. */
export function saveHours(body: Schemas["OpeningHoursInput"], api: ApiClient = browserApi()) {
  return outcomeOf<Schemas["OpeningHoursSaved"]>(async () =>
    api.PUT("/api/v1/management/opening-hours", { body, headers: await csrfHeaders(api) }),
  );
}

/** All of the venue's prices and extras, in order: the first that covers an hour counts. */
export function savePrices(body: Schemas["ManagedPrices"], api: ApiClient = browserApi()) {
  return outcomeOf<Schemas["ManagedPrices"]>(async () =>
    api.PUT("/api/v1/management/prices", { body, headers: await csrfHeaders(api) }),
  );
}

export type ClosedDay = Schemas["ClosedDay"];

export function addClosedDay(body: Schemas["ClosedDayInput"], api: ApiClient = browserApi()) {
  return outcomeOf<Schemas["ClosedDaySaved"]>(async () =>
    api.POST("/api/v1/management/closed-days", { body, headers: await csrfHeaders(api) }),
  );
}

/** Opens a whole closure again. */
export function reopenDays(closedDayIds: string[], api: ApiClient = browserApi()) {
  return outcomeOf<unknown>(async () =>
    api.POST("/api/v1/management/closed-days/reopen", {
      body: { closedDayIds },
      headers: await csrfHeaders(api),
    }),
  );
}

export function removeClosedDay(closedDayId: string, api: ApiClient = browserApi()) {
  return outcomeOf<unknown>(async () =>
    api.DELETE("/api/v1/management/closed-days/{closedDayId}", {
      params: { path: { closedDayId } },
      headers: await csrfHeaders(api),
    }),
  );
}

export function saveRules(body: Schemas["ManagedBookingRules"], api: ApiClient = browserApi()) {
  return outcomeOf<Schemas["ManagedBookingRules"]>(async () =>
    api.PUT("/api/v1/management/booking-rules", { body, headers: await csrfHeaders(api) }),
  );
}

export function setWhatsApp(enabled: boolean, api: ApiClient = browserApi()) {
  return outcomeOf<Schemas["ManagedVenueWhatsApp"]>(async () =>
    api.PUT("/api/v1/management/whatsapp", { body: { enabled }, headers: await csrfHeaders(api) }),
  );
}

/** What the venue tells players about itself. Empty takes it away. */
export function saveAbout(about: string, api: ApiClient = browserApi()) {
  return outcomeOf<Schemas["ManagedVenueAbout"]>(async () =>
    api.PUT("/api/v1/management/about", { body: { about }, headers: await csrfHeaders(api) }),
  );
}

export function setAppBookings(enabled: boolean, api: ApiClient = browserApi()) {
  return outcomeOf<Schemas["ManagedVenueAppBookings"]>(async () =>
    api.PUT("/api/v1/management/app-bookings", { body: { enabled }, headers: await csrfHeaders(api) }),
  );
}
