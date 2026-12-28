import { format, type Messages } from "@/i18n";
import type { Language } from "@/lib/language";
import type { components } from "@/lib/api/schema";

import { plural } from "../games/card";

export type CostSplit = components["schemas"]["CostSplit"];
export type CostSplitInput = components["schemas"]["CostSplitInput"];
export type MyPayment = components["schemas"]["MyPayment"];
export type PaymentMethod = components["schemas"]["PaymentMethod"];

type Texts = Messages["gameSheet"];

/** The court price the API takes, in whole RON (CostSplitInput). */
export const MAX_PRICE = 10000;
/** The longest Revolut link or IBAN the API takes. */
export const MAX_DETAILS = 200;

export const METHODS: readonly PaymentMethod[] = ["revolut", "transfer", "cash"];

/** What the organiser has typed, before it is saved. */
export type Draft = {
  price: string;
  method: PaymentMethod;
  /** The Revolut link and the IBAN are kept apart, so switching the method back does not lose one. */
  details: Record<Exclude<PaymentMethod, "cash">, string>;
};

/**
 * The draft for a cost split as the API gives it. Revolut is chosen until the organiser picks, as in the prototype.
 * Until a price is saved, it is that of the court booked in Courtal, when there is one.
 */
export function draftOf(split: CostSplit, courtPriceRon?: number | null): Draft {
  const method = split.method ?? "revolut";
  const details = { revolut: "", transfer: "" };
  if (method !== "cash" && split.paymentDetails) details[method] = split.paymentDetails;
  return { price: String(split.priceRon ?? (courtPriceRon || "")), method, details };
}

/**
 * What the price field keeps of what is typed: digits, and a comma or a dot. Dropping those too would make 8550 of
 * "85,50" (COURTAL-381).
 */
export function priceText(typed: string): string {
  return typed.replace(/[^0-9.,]/g, "").replace(/^0+(?=\d)/, "");
}

/** The typed price in whole RON, rounded up: "85,50" is 86 and "1.200" is 1200. 0 when there is none. */
export function wholeRon(text: string): number {
  // A comma or a dot before exactly three digits only groups them.
  const plain = text.replace(/[.,](?=\d{3}(?!\d))/g, "").replace(",", ".");
  return Math.ceil(Number.parseFloat(plain)) || 0;
}

/** The price to save: a whole number of RON from 1 to 10000, or null when there is none or it is too high. */
export function priceOf(draft: Draft): number | null {
  const price = wholeRon(draft.price);
  return price >= 1 && price <= MAX_PRICE ? price : null;
}

/** The request that saves a draft, or null while it has no price the API takes. */
export function inputOf(draft: Draft): CostSplitInput | null {
  const priceRon = priceOf(draft);
  if (priceRon === null) return null;
  const details = draft.method === "cash" ? "" : draft.details[draft.method].trim();
  return { priceRon, method: draft.method, paymentDetails: details || null };
}

/** Whether a draft says something the saved split does not, so it has to be saved first. */
export function differs(input: CostSplitInput, split: CostSplit): boolean {
  return (
    input.priceRon !== split.priceRon ||
    input.method !== split.method ||
    (input.paymentDetails ?? null) !== (split.paymentDetails ?? null)
  );
}

/**
 * Each player's share as the organiser types: the price divided by the filled spots, rounded up to the whole
 * RON, as the backend works it out (200 RON for 7 players is 29 RON). 0 with no price, as in the prototype.
 */
export function shareOf(price: string, filledSpots: number): number {
  const ron = wholeRon(price);
  return filledSpots > 0 ? Math.ceil(ron / filledSpots) : 0;
}

/** "Each of 7 players pays". */
export function splitLine(filledSpots: number, t: Texts, language: Language): string {
  return plural(filledSpots, { one: t.eachPaysOne, other: t.eachPaysOther, many: t.eachPaysMany }, language);
}

export function methodLabel(method: PaymentMethod, t: Texts): string {
  return { revolut: t.methodRevolut, transfer: t.methodTransfer, cash: t.methodCash }[method];
}

/** The field for the organiser's details under the method: none for cash. */
export function detailsLabel(method: PaymentMethod, t: Texts): string | null {
  return method === "revolut" ? t.revolutLink : method === "transfer" ? t.iban : null;
}

/** The prototype's toast: "Requests sent, Revolut", "Requests sent, bank transfer", "Requests sent, cash". */
export function requestsSentText(method: PaymentMethod, t: Texts): string {
  const how = { revolut: t.sentRevolut, transfer: t.sentTransfer, cash: t.sentCash }[method];
  return format(t.requestsSent, { method: how });
}

/**
 * The organiser's line for someone who paid another share than the one now, or paid and is out of the split: "Paid 150
 * RON, give back 50 RON". `null` when it matches, or when what they paid is not known.
 */
export function paidLine(player: Pick<CostSplit["players"][number], "paidRon" | "differenceRon">, t: Texts) {
  if (player.paidRon == null || !player.differenceRon) return null;
  const text = player.differenceRon > 0 ? t.paidMore : t.paidLess;
  return format(text, { paid: player.paidRon, n: Math.abs(player.differenceRon) });
}

/** Whether a reminder reaches anybody: a player with an account who has not paid, or paid less than the share now. */
export function someoneOwes(split: Pick<CostSplit, "players">): boolean {
  return split.players.some(
    (player) => !!player.userId && player.inSplit && (!player.paid || (player.differenceRon ?? 0) < 0),
  );
}

/** "Elena 60 RON, Ana": who has paid for the game, and how much when it is known. Empty when nobody has. */
export function paidList(split: Pick<CostSplit, "players">, t: Texts): string {
  return split.players
    .filter((player) => player.paid)
    .map((player) =>
      player.paidRon
        ? `${player.firstName} ${format(t.amountRon, { amount: player.paidRon })}`
        : player.firstName,
    )
    .join(", ");
}

/** The same for the player: "You paid 150 RON. Andrei gives you back 50 RON." */
export function myPaidLine(payment: MyPayment, t: Texts): string | null {
  if (payment.paidRon == null || !payment.differenceRon) return null;
  const text = payment.differenceRon > 0 ? t.youPaidMore : t.youPaidLess;
  return format(text, {
    paid: payment.paidRon,
    n: Math.abs(payment.differenceRon),
    name: payment.organiserFirstName,
  });
}

/** The player's side: "To Andrei by Revolut". */
export function payToLine(payment: MyPayment, t: Texts): string {
  const text = { revolut: t.payToRevolut, transfer: t.payToTransfer, cash: t.payToCash }[payment.method];
  return format(text, { name: payment.organiserFirstName });
}

/**
 * The organiser's Revolut link, when it is one that can be opened: only https links, so a typed text never
 * becomes a link to somewhere else.
 */
export function revolutLink(payment: MyPayment): string | null {
  if (payment.method !== "revolut" || !payment.paymentDetails) return null;
  try {
    const url = new URL(payment.paymentDetails.trim());
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

export type Attendance = components["schemas"]["Attendance"];

/** The choices for whether a player came (F5), in the order the organiser sees them. */
export const ATTENDANCE: readonly Attendance[] = ["came", "no_show", "late_cancel"];

/**
 * Whether the split is also the attendance list (COURTAL-165): from the game's start, every player has an
 * attendance, so Came, Did not come or Cancelled late sits next to Paid.
 */
export function showsAttendance(split: Pick<CostSplit, "players">): boolean {
  return split.players.some((player) => player.attendance !== null);
}
