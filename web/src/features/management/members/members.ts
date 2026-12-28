import type { components } from "@/lib/api/schema";
import { addDays } from "@/lib/dates";
import type { Language } from "@/lib/language";

import { phoneNumber, type CourtMember } from "../calendar/day";

/** The venue's members, the customers with an "abonament" (COURTAL-299). */
export type MemberInput = components["schemas"]["CourtMemberInput"];

/** From this many days before its last one, a membership counts as ending soon. */
export const SOON = 14;

/** Where a membership stands today. Its first and last days both count. */
export type Standing = "coming" | "active" | "ending" | "ended";

export function standingOf({ firstDay, lastDay }: CourtMember, today: string): Standing {
  if (lastDay < today) return "ended";
  if (firstDay > today) return "coming";
  return lastDay <= addDays(today, SOON) ? "ending" : "active";
}

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

const digitsOf = (text: string) =>
  text
    .replace(/\D/g, "")
    .replace(/^(00)?40(?=\d{3})/, "")
    .replace(/^0/, "");

/** Whether a part of a name, without its accents, or of a phone number is this member's. */
export function matches({ name, phone }: CourtMember, text: string): boolean {
  if (/^[+\d ().\-/]+$/.test(text.trim())) {
    const digits = digitsOf(text);
    return digits.length > 0 && digitsOf(phone).includes(digits);
  }
  return plain(name).includes(plain(text));
}

export type Shown = "all" | "ending" | "ended";

/** The members for a filter and a search: by name, but those that end soon by when they do. */
export function shownOf(
  members: readonly CourtMember[],
  { shown, text, today, language }: { shown: Shown; text: string; today: string; language: Language },
): CourtMember[] {
  const byName = (a: CourtMember, b: CourtMember) => a.name.localeCompare(b.name, language);
  return members
    .filter((member) => shown === "all" || standingOf(member, today) === shown)
    .filter((member) => !text.trim() || matches(member, text))
    .sort((a, b) =>
      shown === "ending"
        ? a.lastDay.localeCompare(b.lastDay) || byName(a, b)
        : shown === "ended"
          ? b.lastDay.localeCompare(a.lastDay) || byName(a, b)
          : byName(a, b),
    );
}

/**
 * The days some months give. A new membership starts on its first day, and one that ended is renewed from today
 * (COURTAL-359). One that still runs gets the months after its last day, so renewing early loses none (COURTAL-378).
 */
export function monthsFor(
  member: CourtMember | null,
  firstDay: string,
  months: number,
  today: string,
): { firstDay: string; lastDay: string } {
  // Another first day was chosen: the months count from there.
  if (!member || firstDay !== member.firstDay) return { firstDay, lastDay: lastDayOf(firstDay, months) };
  const standing = standingOf(member, today);
  if (standing === "ended") return { firstDay: today, lastDay: lastDayOf(today, months) };
  if (standing === "coming") return { firstDay, lastDay: lastDayOf(firstDay, months) };
  return { firstDay, lastDay: lastDayOf(addDays(member.lastDay, 1), months) };
}

/** The last day of a membership of some months: 1 November and 3 months is 31 January. */
export function lastDayOf(firstDay: string, months: number): string {
  const [year, month, day] = firstDay.split("-").map(Number);
  // The same day of a later month, or that month's last one: 31 January and a month is 27 February.
  const length = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  const same = new Date(Date.UTC(year, month - 1 + months, Math.min(day, length), 12));
  return addDays(same.toISOString().slice(0, 10), -1);
}

/** "1 nov 2026", in a row of dates. */
export function dayText(date: string, language: Language): string {
  return new Intl.DateTimeFormat(language === "ro" ? "ro-RO" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  })
    .format(new Date(`${date}T12:00:00Z`))
    .replace(".", "");
}

/** How many members the booking panel offers while a name or a number is typed. */
const OFFERED = 3;

/** The members the typed name or number may be, until one of them is in the form. */
export function offersFor(members: readonly CourtMember[], name: string, phone: string): CourtMember[] {
  const number = phoneNumber(phone);
  if (members.some((member) => member.phone === number && member.name === name.trim())) return [];
  const typed =
    digitsOf(phone).length >= 4 ? phone : phone.trim() === "" && name.trim().length >= 2 ? name : "";
  return typed ? members.filter((member) => matches(member, typed)).slice(0, OFFERED) : [];
}

/** The member with this phone number, whether or not the membership is valid. */
export function memberWith(members: readonly CourtMember[], phone: string): CourtMember | undefined {
  const number = phoneNumber(phone);
  return number ? members.find((member) => member.phone === number) : undefined;
}
