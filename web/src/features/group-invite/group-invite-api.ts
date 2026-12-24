import { csrfHeaders } from "@/lib/api/browser";
import type { ApiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

export type GroupInvite = components["schemas"]["PublicGroupInvite"];

const PROBLEM = "https://courtal.app/problems/";

/** `missing`: no group has this code, or it is not for this viewer. `failed`: try again. */
export type LoadedGroupInvite =
  { kind: "ok"; invite: GroupInvite } | { kind: "missing" } | { kind: "failed" };

/** Whether a code looks like one: letters and digits, as in courtal.app/j/V6MR. */
export function validGroupCode(code: string): boolean {
  return /^[A-Za-z0-9]{3,16}$/.test(code);
}

/** The group link's page (`GET /api/v1/public/group-invites/{code}`): never the members. */
export async function loadGroupInvite(
  api: ApiClient,
  code: string,
  headers: Record<string, string> = {},
): Promise<LoadedGroupInvite> {
  try {
    const { data, response } = await api.GET("/api/v1/public/group-invites/{code}", {
      params: { path: { code } },
      headers,
    });
    if (data) return { kind: "ok", invite: data };
    return response.status === 404 ? { kind: "missing" } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

/** What a tap on the page's button did. */
export type GroupAnswer =
  | { kind: "member" }
  | { kind: "requested" }
  | { kind: "declined" }
  | { kind: "gone" }
  | { kind: "sign-in" }
  | { kind: "already" }
  | { kind: "too-many" }
  | { kind: "failed" };

function problemKind(error: unknown): string {
  const type = (error as { type?: string } | undefined)?.type ?? "";
  return type.startsWith(PROBLEM) ? type.slice(PROBLEM.length) : "";
}

/** "Ask to join" or "Join group" (`POST /api/v1/group-invites/{code}/join`). */
export async function joinGroup(api: ApiClient, code: string): Promise<GroupAnswer> {
  try {
    const { data, error, response } = await api.POST("/api/v1/group-invites/{code}/join", {
      params: { path: { code } },
      headers: await csrfHeaders(api),
    });
    if (data) return { kind: data.status };
    if (response.status === 401) return { kind: "sign-in" };
    if (response.status === 404) return { kind: "gone" };
    if (response.status === 429) return { kind: "too-many" };
    if (response.status === 409)
      return { kind: problemKind(error) === "request-declined" ? "declined" : "already" };
    return { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

/** Accept or Decline the organiser's invitation. */
export async function answerInvitation(
  api: ApiClient,
  groupId: string,
  accept: boolean,
): Promise<GroupAnswer> {
  try {
    const params = { path: { groupId } };
    const headers = await csrfHeaders(api);
    const { response } = accept
      ? await api.POST("/api/v1/groups/{groupId}/invitation/accept", { params, headers })
      : await api.POST("/api/v1/groups/{groupId}/invitation/decline", { params, headers });
    if (response.ok) return { kind: accept ? "member" : "declined" };
    if (response.status === 401) return { kind: "sign-in" };
    if (response.status === 404) return { kind: "gone" };
    return { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}
