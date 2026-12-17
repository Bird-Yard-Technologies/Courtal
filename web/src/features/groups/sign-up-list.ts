import { format, type Messages } from "@/i18n";
import type { components } from "@/lib/api/schema";
import { bucharestTime } from "@/lib/dates";

export type SignUpList = components["schemas"]["SignUpList"];
export type SignUpEntry = components["schemas"]["SignUpEntry"];
export type SignUpReason = components["schemas"]["SignUpReason"];

type Texts = Messages["signUpList"];

/**
 * Why a player has their place, for the organiser (`SignUpReason`, written by the client): "Group A has
 * priority", "Signed up at 18:04", "Moved by you".
 */
export function reasonText(
  entry: Pick<SignUpEntry, "reason" | "signedUpAt">,
  list: Pick<SignUpList, "prioritySubgroup">,
  t: Texts,
): string {
  if (entry.reason === "priority_group") {
    return format(t.reasons.priority_group, { letter: (list.prioritySubgroup ?? "a").toUpperCase() });
  }
  if (entry.reason === "sign_up_order") {
    return entry.signedUpAt ? format(t.reasons.sign_up_order, { time: bucharestTime(entry.signedUpAt) }) : "";
  }
  return t.reasons[entry.reason];
}

/** Nobody but the organiser has a place yet, and nobody waits. */
export function nobodySignedUp(list: SignUpList): boolean {
  return list.playing.every((entry) => entry.reason === "organiser") && list.reserves.length === 0;
}

/** The free spots to offer "Find a replacement" on, after the close. */
export function freeSpots(list: SignUpList): { positionId: string | null; open: number }[] {
  return list.state === "decided" ? list.openPositions.filter((spot) => spot.open > 0) : [];
}
