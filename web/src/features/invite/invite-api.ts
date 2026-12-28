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

export type WaitFailure = JoinFailure | "spot-free" | "request-declined";
export type Waited = { ok: true; gameId: string; place: number } | { ok: false; why: WaitFailure };

const WAIT_CONFLICTS: readonly WaitFailure[] = [...CONFLICTS, "spot-free", "request-declined"];

/** Waits for a spot of a full game, or of a full position (COURTAL-424). Needs an account, as joining does. */
export async function waitInvite(api: ApiClient, code: string, positionId: string | null): Promise<Waited> {
  try {
    const { data, error, response } = await api.POST("/api/v1/invites/{code}/waiting-list", {
      params: { path: { code } },
      body: { positionId },
      headers: await csrfHeaders(api),
    });
    if (data) return { ok: true, gameId: data.gameId, place: data.place };
    if (response.status === 401) return { ok: false, why: "sign-in" };
    if (response.status === 404) return { ok: false, why: "missing" };
    const type = (error as Problem | undefined)?.type ?? "";
    const kind = type.startsWith(PROBLEM) ? type.slice(PROBLEM.length) : "";
    return { ok: false, why: WAIT_CONFLICTS.find((reason) => reason === kind) ?? "failed" };
  } catch {
    return { ok: false, why: "failed" };
  }
}

/** Stops waiting. True when I no longer wait, also when I had already stopped. */
export async function stopWaiting(api: ApiClient, gameId: string): Promise<boolean> {
  try {
    const { response } = await api.DELETE("/api/v1/games/{gameId}/my-spot", {
      params: { path: { gameId } },
      headers: await csrfHeaders(api),
    });
    return response.ok || response.status === 409;
  } catch {
    return false;
  }
}
