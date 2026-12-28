import { csrfHeaders } from "@/lib/api/browser";
import type { ApiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import type { Language } from "@/lib/language";

import type { Invite, JoinBody } from "./invite";

type Problem = components["schemas"]["Problem"];
export type JoinResult = components["schemas"]["JoinResult"];

const PROBLEM = "https://courtal.app/problems/";

/** `missing`: no game has this code. `failed`: the API could not be reached or refused, try again. */
export type Loaded = { kind: "ok"; invite: Invite } | { kind: "missing" } | { kind: "failed" };

/**
 * The invite page's data. The game's title comes in the page's language, so the language is sent with
 * every call. `headers`: on the server, the visitor's address, which the API counts its limit by.
 */
export async function loadInvite(
  api: ApiClient,
  code: string,
  language: Language,
  headers: Record<string, string> = {},
): Promise<Loaded> {
  try {
    const { data, response } = await api.GET("/api/v1/public/invites/{code}", {
      params: { path: { code } },
      headers: { "Accept-Language": language, ...headers },
    });
    if (data) return { kind: "ok", invite: data };
    return response.status === 404 ? { kind: "missing" } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

/**
 * Why joining did not work:
 * - sign-in: no session, or it ran out (401);
 * - position-full, game-full, game-cancelled, game-past, already-joined: the API's reasons (409);
 * - already-member: in the game's group, so they sign up in the game itself (409);
 * - missing: the game is gone (404);
 * - failed: anything else, too many tries and an unreachable API included.
 */
export type JoinFailure =
  | "sign-in"
  | "position-full"
  | "game-full"
  | "game-cancelled"
  | "game-past"
  | "already-joined"
  | "already-member"
  | "missing"
  | "failed";

export type Joined = { ok: true; result: JoinResult } | { ok: false; why: JoinFailure };

const CONFLICTS: readonly JoinFailure[] = [
  "position-full",
  "game-full",
  "game-cancelled",
  "game-past",
  "already-joined",
  "already-member",
];

/** Takes a spot from the invite link. Needs an account (decision D2). */
export async function joinInvite(api: ApiClient, code: string, body: JoinBody): Promise<Joined> {
  try {
    const { data, error, response } = await api.POST("/api/v1/invites/{code}/join", {
      params: { path: { code } },
      body,
      headers: await csrfHeaders(api),
    });
    if (data) return { ok: true, result: data };
    if (response.status === 401) return { ok: false, why: "sign-in" };
    if (response.status === 404) return { ok: false, why: "missing" };
    const type = (error as Problem | undefined)?.type ?? "";
    const kind = type.startsWith(PROBLEM) ? type.slice(PROBLEM.length) : "";
    const conflict = CONFLICTS.find((reason) => reason === kind);
    return { ok: false, why: response.status === 409 && conflict ? conflict : "failed" };
  } catch {
    return { ok: false, why: "failed" };
  }
}
