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

/** Takes a court out. `coming`: how many bookings that have not ended are in the way. */
export async function removeCourt(
  courtId: string,
  api: ApiClient = browserApi(),
): Promise<Outcome<unknown> | { status: "coming"; count: number }> {
  let count = 0;
  const outcome = await outcomeOf<unknown>(async () => {
    const answer = await api.DELETE("/api/v1/management/courts/{courtId}", {
      params: { path: { courtId } },
      headers: await csrfHeaders(api),
    });
    if (answer.response.status === 409) {
      count = (answer.error as Schemas["CourtHasBookingsProblem"] | undefined)?.bookingCount ?? 0;
    }
    return answer;
  });
  return count > 0 ? { status: "coming", count } : outcome;
}
