import type { components } from "@/lib/api/schema";
import { dateWithYear } from "@/lib/dates";
import type { Language } from "@/lib/language";

import { priceFrom } from "./courts";
import { endsAfter, weekdayName } from "./hours";

/** What an hour costs by hour, day and season, and what is added on top (COURTAL-335). */

export type Prices = components["schemas"]["ManagedPrices"];
export type Price = components["schemas"]["ManagedPrice"];
export type Extra = components["schemas"]["ManagedPriceExtra"];
export type Weekday = Price["weekdays"][number];

export const WEEK: readonly Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
/** The most the API takes, of each. */
export const MOST = 60;

/** A price or an extra while it is changed: amounts as they are typed, and empty dates for no limit. */
export type PriceDraft = Omit<Extra, "firstDay" | "lastDay" | "perHourRon"> & {
  firstDay: string;
  lastDay: string;
  price: string;
  member: string;
};

export type Field = "courts" | "days" | "season" | "hours" | "price" | "member";

/** Every court, every day, from when the venue opens to when it closes. */
export const newDraft = (hours: { opensAt: string; closesAt: string }[]): PriceDraft => ({
  courtIds: [],
  weekdays: [...WEEK],
  fromTime: hours[0]?.opensAt ?? "08:00",
  toTime: hours[hours.length - 1]?.closesAt ?? "22:00",
  firstDay: "",
  lastDay: "",
  price: "",
  member: "",
});

export const draftOfPrice = (rule: Extra | Price): PriceDraft => ({
  courtIds: rule.courtIds,
  weekdays: rule.weekdays,
  fromTime: rule.fromTime,
  toTime: rule.toTime,
  firstDay: rule.firstDay ?? "",
  lastDay: rule.lastDay ?? "",
  price: String(rule.perHourRon),
  member: "memberPerHourRon" in rule && rule.memberPerHourRon !== null ? String(rule.memberPerHourRon) : "",
});

/** What to save, or the fields that are not right, from the top. `some`: only the courts that are ticked. */
export function ruleOf(draft: PriceDraft, some: boolean): Price | { wrong: Field[] } {
  const { price, member, firstDay, lastDay, ...rest } = draft;
  const perHourRon = priceFrom(price);
  const memberPerHourRon = member.trim() ? priceFrom(member) : null;
  const wrong: Field[] = [];
  if (perHourRon === null) wrong.push("price");
  if (member.trim() && memberPerHourRon === null) wrong.push("member");
  if (!endsAfter({ opensAt: rest.fromTime, closesAt: rest.toTime })) wrong.push("hours");
  if (rest.weekdays.length === 0) wrong.push("days");
  if (firstDay && lastDay && lastDay < firstDay) wrong.push("season");
  if (some && rest.courtIds.length === 0) wrong.push("courts");
  if (perHourRon === null || wrong.length > 0) return { wrong };
  return {
    ...rest,
    courtIds: some ? rest.courtIds : [],
    weekdays: WEEK.filter((day) => rest.weekdays.includes(day)),
    firstDay: firstDay || null,
    lastDay: lastDay || null,
    perHourRon,
    memberPerHourRon,
  };
}

/** An extra is the same for members. */
export function extraOf(rule: Price): Extra {
  const { memberPerHourRon, ...extra } = rule;
  void memberPerHourRon;
  return extra;
}

/** The days in a few words: "Luni-Vineri", "Sâmbătă, Duminică", or the words for all of them. */
export function daysText(weekdays: readonly Weekday[], everyDay: string, language: Language): string {
  if (weekdays.length === WEEK.length) return everyDay;
  const parts: string[] = [];
  for (let first = 0; first < WEEK.length; first += 1) {
    if (!weekdays.includes(WEEK[first])) continue;
    let last = first;
    while (last + 1 < WEEK.length && weekdays.includes(WEEK[last + 1])) last += 1;
    const names = WEEK.slice(first, last + 1).map((day) => weekdayName(day, language));
    if (names.length > 2) parts.push(`${names[0]}-${names[names.length - 1]}`);
    else parts.push(...names);
    first = last;
  }
  return parts.join(", ");
}

/** When it counts, for `format`, or null when it always does. */
export function season(
  { firstDay, lastDay }: Pick<Extra, "firstDay" | "lastDay">,
  language: Language,
): { kind: "between" | "from" | "until"; first: string; last: string } | null {
  if (!firstDay && !lastDay) return null;
  return {
    kind: firstDay && lastDay ? "between" : firstDay ? "from" : "until",
    first: firstDay ? dateWithYear(firstDay, language) : "",
    last: lastDay ? dateWithYear(lastDay, language) : "",
  };
}
