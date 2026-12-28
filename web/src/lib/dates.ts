import type { Language } from "@/lib/language";

/** Every date and time in Courtal is in Cluj-Napoca's time zone (AGENTS.md section 6). */
export const ZONE = "Europe/Bucharest";

const LOCALE: Record<Language, string> = { en: "en-GB", ro: "ro-RO" };

/** Today in Bucharest, as "YYYY-MM-DD". */
export function bucharestToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(now);
}

/** Noon UTC on a "YYYY-MM-DD" date: the same calendar day in Bucharest, so formatters give that day. */
function noonOf(date: string, addDays = 0): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + addDays, 12));
}

function formatDate(date: Date, language: Language, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(LOCALE[language], { timeZone: ZONE, ...options }).format(date);
}

export type CalendarDay = {
  /** "YYYY-MM-DD", as the API takes it. */
  date: string;
  /** The weekday's initial, shown above the circle: "T", or "J" in Romanian. */
  initial: string;
  /** The day of the month. */
  day: number;
  /** The full date for screen readers: "Thursday 10 December", "joi, 10 decembrie". */
  label: string;
};

/** `count` days from `today` ("YYYY-MM-DD"), today first. */
export function daysFrom(today: string, count: number, language: Language): CalendarDay[] {
  return Array.from({ length: count }, (_, i) => {
    const date = noonOf(today, i);
    return {
      date: date.toISOString().slice(0, 10),
      initial: formatDate(date, language, { weekday: "narrow" }).toLocaleUpperCase(LOCALE[language]),
      day: date.getUTCDate(),
      label: formatDate(date, language, { weekday: "long", day: "numeric", month: "long" }),
    };
  });
}

/** The weekday of a "YYYY-MM-DD" date, as written inside a sentence: "Wednesday", "miercuri". */
export function weekdayOf(date: string, language: Language): string {
  return formatDate(noonOf(date), language, { weekday: "long" });
}

/** The calendar day of a UTC timestamp in Bucharest, as "YYYY-MM-DD". */
export function bucharestDate(timestamp: string): string {
  return bucharestToday(new Date(timestamp));
}

/** The time of a UTC timestamp in Bucharest: "19:00". */
export function bucharestTime(timestamp: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(timestamp));
}

/** The day after a "YYYY-MM-DD" date. */
export function nextDay(date: string): string {
  return noonOf(date, 1).toISOString().slice(0, 10);
}

/** 0 for Monday to 6 for Sunday, the order of WEEKDAYS in the seed. */
export function weekdayIndex(date: string): number {
  return (noonOf(date).getUTCDay() + 6) % 7;
}

/** A date at the start of a line: "Saturday 5 Dec", "Sâmbătă 5 dec". */
export function longDate(date: string, language: Language): string {
  const day = noonOf(date);
  const weekday = formatDate(day, language, { weekday: "long" });
  const month = formatDate(day, language, { month: "short" }).replace(".", "");
  const text = `${weekday} ${day.getUTCDate()} ${month}`;
  return text.charAt(0).toLocaleUpperCase(LOCALE[language]) + text.slice(1);
}

/** A short date for titles: "Wed 2 Dec", "Mie 2 dec". */
export function shortDate(date: string, language: Language): string {
  const day = noonOf(date);
  const weekday = formatDate(day, language, { weekday: "short" }).replace(".", "");
  const month = formatDate(day, language, { month: "short" }).replace(".", "");
  const text = `${weekday} ${day.getUTCDate()} ${month}`;
  return text.charAt(0).toLocaleUpperCase(LOCALE[language]) + text.slice(1);
}

/**
 * The same inside a sentence: "Sign-up closes Wed 2 Dec", "Înscrierea se închide mie 2 dec". Romanian writes days with
 * a small letter, English does not.
 */
export function dateInText(date: string, language: Language): string {
  return dayInText(shortDate(date, language), language);
}

/** A day's name, or a text that starts with one, inside a sentence. */
export function dayInText(day: string, language: Language): string {
  return language === "ro" ? day.charAt(0).toLocaleLowerCase(LOCALE.ro) + day.slice(1) : day;
}

/** A date in full for titles: "Friday 4 December", "Vineri 4 decembrie". */
export function fullDate(date: string, language: Language): string {
  const day = noonOf(date);
  const weekday = formatDate(day, language, { weekday: "long" });
  const month = formatDate(day, language, { month: "long" });
  const text = `${weekday} ${day.getUTCDate()} ${month}`;
  return text.charAt(0).toLocaleUpperCase(LOCALE[language]) + text.slice(1);
}

/** A date with its year, for one that can be far away: "1 May 2027", "1 mai 2027". */
export function dateWithYear(date: string, language: Language): string {
  const day = noonOf(date);
  const month = formatDate(day, language, { month: "short" }).replace(".", "");
  return `${day.getUTCDate()} ${month} ${day.getUTCFullYear()}`;
}

/** The date `days` days after `date`: "YYYY-MM-DD". */
export function addDays(date: string, days: number): string {
  return noonOf(date, days).toISOString().slice(0, 10);
}

/** A date as screen readers hear it: "Thursday 10 December", "joi, 10 decembrie". */
export function spokenDate(date: string, language: Language): string {
  return formatDate(noonOf(date), language, { weekday: "long", day: "numeric", month: "long" });
}

/** The hour in Bucharest, 0 to 23. */
export function bucharestHour(now: Date = new Date()): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", hourCycle: "h23" }).format(now),
  );
}
