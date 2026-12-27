import { browserApi, csrfHeaders } from "@/lib/api/browser";
import type { ApiClient } from "@/lib/api/client";

import type { CourtMember } from "../calendar/day";
import { outcomeOf } from "../calendar/schedule";
import type { MemberInput } from "./members";

type Problem = { type?: string };

/** The members, or null when they could not be loaded: an empty list would say there are none. */
export async function loadAllMembers(api: ApiClient = browserApi()): Promise<CourtMember[] | null> {
  try {
    const { data } = await api.GET("/api/v1/management/members");
    return data?.members ?? null;
  } catch {
    return null;
  }
}

/**
 * Adds a member, or saves one. `already`: another member has this phone number. `changed`: a colleague changed or
 * deleted the member meanwhile.
 */
export async function saveMember(memberId: string | null, body: MemberInput, api: ApiClient = browserApi()) {
  let already = false;
  const outcome = await outcomeOf<CourtMember>(async () => {
    const headers = await csrfHeaders(api);
    const answer = memberId
      ? await api.PUT("/api/v1/management/members/{memberId}", {
          params: { path: { memberId } },
          body,
          headers,
        })
      : await api.POST("/api/v1/management/members", { body, headers });
    already = Boolean((answer.error as Problem | undefined)?.type?.endsWith("/already-a-member"));
    return answer;
  });
  return already ? { status: "already" as const } : outcome;
}

export function deleteMember(memberId: string, api: ApiClient = browserApi()) {
  return outcomeOf<unknown>(async () =>
    api.DELETE("/api/v1/management/members/{memberId}", {
      params: { path: { memberId } },
      headers: await csrfHeaders(api),
    }),
  );
}
