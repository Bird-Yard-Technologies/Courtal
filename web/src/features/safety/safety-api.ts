import { browserApi, csrfHeaders } from "@/lib/api/browser";
import type { components } from "@/lib/api/schema";

export type ReportReason = components["schemas"]["ReportReason"];
export type BlockedPlayer = components["schemas"]["BlockedPlayer"];

/** The reasons, in the order the report sheet lists them. */
export const REASONS: readonly ReportReason[] = ["harassment", "offensive", "spam", "other"];

/** The longest text a report takes. */
export const MAX_REPORT_TEXT = 500;

/**
 * What is reported: a player, a chat message (its sender is the player reported), or a game's notes (its
 * organiser is, COURTAL-214).
 */
export type Reported =
  | { kind: "player"; userId: string }
  | { kind: "message"; messageId: string }
  | { kind: "notes"; gameId: string };

/** The report sheet's parameter in the URL: `player:{userId}`, `message:{messageId}` or `notes:{gameId}`. */
export function reportParam(reported: Reported): string {
  if (reported.kind === "player") return `player:${reported.userId}`;
  return reported.kind === "message" ? `message:${reported.messageId}` : `notes:${reported.gameId}`;
}

export function parseReportParam(param: string | undefined): Reported | null {
  const [kind, id] = param?.split(":") ?? [];
  if (!id) return null;
  if (kind === "player") return { kind, userId: id };
  if (kind === "message") return { kind, messageId: id };
  if (kind === "notes") return { kind, gameId: id };
  return null;
}

export type ReportResult = "sent" | "gone" | "too-many" | "failed";

/** Sends a report to the team (`POST /api/v1/reports`). The reported player is never told. */
export async function sendReport(
  reported: Reported,
  reason: ReportReason,
  text: string,
): Promise<ReportResult> {
  try {
    const api = browserApi();
    // Exactly one of userId, messageId and gameId.
    const what =
      reported.kind === "player"
        ? { userId: reported.userId }
        : reported.kind === "message"
          ? { messageId: reported.messageId }
          : { gameId: reported.gameId };
    const trimmed = text.trim();
    const { response } = await api.POST("/api/v1/reports", {
      body: { ...what, reason, ...(trimmed ? { text: trimmed } : {}) },
      headers: await csrfHeaders(api),
    });
    if (response.ok) return "sent";
    if (response.status === 404) return "gone";
    if (response.status === 429) return "too-many";
    return "failed";
  } catch {
    return "failed";
  }
}

/** Blocks or unblocks a player (`PUT` or `DELETE /api/v1/me/blocks/{userId}`). True when it worked. */
export async function setBlocked(userId: string, blocked: boolean): Promise<boolean> {
  try {
    const api = browserApi();
    const params = { path: { userId } };
    const headers = await csrfHeaders(api);
    const { response } = blocked
      ? await api.PUT("/api/v1/me/blocks/{userId}", { params, headers })
      : await api.DELETE("/api/v1/me/blocks/{userId}", { params, headers });
    return response.ok;
  } catch {
    return false;
  }
}

/** A page of the players I blocked, newest first, or null when it could not be loaded. */
export async function loadBlocks(
  cursor?: string,
): Promise<{ items: BlockedPlayer[]; nextCursor: string | null } | null> {
  try {
    const { data } = await browserApi().GET("/api/v1/me/blocks", {
      params: { query: cursor ? { cursor } : {} },
    });
    return data ?? null;
  } catch {
    return null;
  }
}
