import type { Locator, Page } from "@playwright/test";

import type { components } from "../src/lib/api/schema";
import { addDays } from "../src/lib/dates";

type Schemas = components["schemas"];
type Booking = Schemas["CourtBooking"];
type Block = Schemas["CourtBlock"];
type Schedule = Schemas["Schedule"];

/*
 * Stands in for the venue calendar's backend, with the approved design's day: the same made-up people at
 * the same times, on Thursday 17 December 2026, and 14:30 on the clock. It keeps what is changed, so the
 * calendar can ask again.
 */

export const TODAY = "2026-12-17";
const NOW = "2026-12-17T12:30:00Z";

const at = (time: string) => new Date(`${TODAY}T${time}:00+02:00`).toISOString().replace(".000", "");

type Collected = Booking["collected"];
const NOTHING: Collected = { cashRon: 0, cardRon: 0, otherRon: 0 };
const sum = ({ cashRon, cardRon, otherRon }: Collected) => cashRon + cardRon + otherRon;

/** What was still to collect came in, as the backend keeps it. */
const collect = (had: Collected, price: number, how: Booking["paidWith"]): Collected => {
  const key = `${how ?? "other"}Ron` as const;
  return { ...had, [key]: had[key] + Math.max(0, price - sum(had)) };
};

export function booking(
  court: number,
  from: string,
  to: string,
  customerName: string,
  more: Partial<Booking> = {},
): Booking {
  const lengthMinutes = (Date.parse(at(to)) - Date.parse(at(from))) / 60_000;
  const { priceRon = 2 * lengthMinutes, paid = true, paidWith = null } = more;
  return {
    id: `b-${court}-${from}`,
    courtId: `court-${court}`,
    courtName: `Teren ${court}`,
    sportId: "tennis",
    startsAt: at(from),
    endsAt: at(to),
    lengthMinutes,
    customerName,
    customerPhone: "+40700000120",
    priceRon,
    paid,
    paidWith,
    collected: paid ? collect(NOTHING, priceRon, paidWith) : NOTHING,
    ownPrice: false,
    member: false,
    noShow: false,
    status: "confirmed",
    source: "manual",
    version: 1,
    seriesId: null,
    note: null,
    addedAt: "2026-12-14T08:12:00Z",
    addedBy: "Ana",
    changedAt: null,
    changedBy: null,
    changedByPlayer: false,
    ...more,
  };
}

const OPEN = [{ opensAt: "07:00", closesAt: "23:00" }];

export type Calendar = {
  schedule: Schedule;
  /** Bookings on other days than the design's. */
  elsewhere: Booking[];
  /** The changes the website asked for, such as "PATCH b-2-19:00" with its body. */
  changes: { call: string; body: unknown }[];
  /** The days that were asked for. */
  asked: string[];
  /** Answers the next changes this way, instead of saving them. */
  refuse?: number;
  /** The texts that were searched for. */
  searched: string[];
  /** The venue's prices by hour and day. None: a court's own price, always. */
  prices?: Schemas["ManagedVenue"]["prices"];
  members: Schemas["CourtMember"][];
  /** Bookings already made at a price that a membership changed. */
  oldPrices: Schemas["MemberPrices"];
  /** What Settings reads and changes. */
  venue: Schemas["ManagedVenue"];
  /** Days the venue is closed, for a booking that repeats. */
  closedDays?: string[];
  /** Answers taking a court out with this many bookings in the way. */
  coming?: number;
  /** Bookings that the next saved hours leave outside. */
  outside: Booking[];
  /** While true, the schedule gets no answer. */
  down?: boolean;
  /** Why the first court is closed, on every day. It is open when this is not set. */
  closed?: string;
  /** The only day it is closed, instead of every day. */
  closedOn?: string;
  /** The schedule's answers wait for this. */
  hold?: Promise<void>;
};

const courtsOf = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: `court-${i + 1}`, name: `Teren ${i + 1}` }));

export async function setUpCalendar(page: Page, courts = 3): Promise<Calendar> {
  const calendar: Calendar = {
    schedule: {
      courts: courtsOf(courts).map((court) => ({ ...court, active: true })),
      days: [],
      bookings: [
        booking(1, "08:00", "09:00", "Popescu A."),
        booking(1, "17:00", "18:00", "Club juniori"),
        booking(1, "19:00", "20:00", "Iarina", { customerPhone: "+40700000131" }),
        booking(1, "21:00", "22:00", "Andrei M."),
        booking(2, "18:00", "19:00", "David B."),
        booking(2, "19:00", "20:30", "Ionescu D.", {
          customerPhone: "+40700000124",
          paid: false,
          source: "whatsapp",
          addedBy: null,
        }),
        booking(3, "07:00", "08:30", "Radu P."),
        booking(3, "12:00", "13:00", "Elena S."),
        booking(3, "17:00", "19:00", "Fam. Mureșan"),
        booking(3, "20:00", "21:00", "Vlad T."),
      ],
      blocks: [
        {
          id: "block-1",
          courtId: "court-2",
          reason: "maintenance",
          startsAt: at("09:00"),
          endsAt: at("11:00"),
          lengthMinutes: 120,
          version: 1,
          seriesId: null,
        },
      ],
      playersToCall: [],
      cancelled: [],
      playerChanges: [],
    },
    elsewhere: [],
    changes: [],
    asked: [],
    searched: [],
    members: [],
    oldPrices: { bookings: 0, nowRon: 0, newRon: 0 },
    venue: undefined!,
    outside: [],
  };

  await page.clock.install({ time: new Date(NOW) });
  const weekdays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
  const venue: Schemas["ManagedVenue"] = {
    id: "0b9c6f5e-4a51-4d8e-9a3f-5d0a1c2e7b10",
    slug: "demo",
    name: "Baza demo Courtal",
    courts: courtsOf(courts).map((court) => ({
      ...court,
      sportIds: ["tennis"],
      surface: "clay",
      indoor: false,
      pricePerHourRon: 120,
      openingHours: null,
    })),
    openingHours: { days: weekdays.map((weekday) => ({ weekday, hours: OPEN })) },
    closedDays: [],
    bookingRules: {
      slotStepMinutes: 30,
      lengthsMinutes: [60, 90, 120],
      minNoticeMinutes: 60,
      maxDaysAhead: 14,
      cancelNoticeMinutes: 240,
    },
    prices: { version: "v0", prices: [], extras: [] },
    whatsapp: { enabled: true, link: null },
    appBookings: { enabled: false },
    listed: true,
    about: null,
  };
  calendar.venue = venue;
  await page.route("**/api/v1/management/venue", (route) =>
    route.fulfill({ json: { ...calendar.venue, prices: calendar.prices ?? calendar.venue.prices } }),
  );
  await setUpSettings(page, calendar);
  let joined = 0;
  await page.route("**/api/v1/management/member-prices", (route) => {
    const body = route.request().postDataJSON() as Schemas["MemberPricesCheck"];
    const json = calendar.oldPrices;
    if (body.change) {
      calendar.changes.push({ call: "POST member-prices", body });
      calendar.oldPrices = { bookings: 0, nowRon: 0, newRon: 0 };
    }
    return route.fulfill({ json });
  });
  await page.route(/\/api\/v1\/management\/members(\/[^/]+)?$/, (route) => {
    const request = route.request();
    const id = new URL(request.url()).pathname.split("/")[5];
    if (request.method() === "GET") {
      if (calendar.down) return route.abort();
      return route.fulfill({ json: { members: calendar.members } });
    }
    const body = request.postDataJSON();
    calendar.changes.push({ call: [request.method(), id ?? "members"].join(" "), body });
    if (calendar.refuse) return route.fulfill({ status: calendar.refuse, json: { status: calendar.refuse } });
    const others = calendar.members.filter((member) => member.id !== id);
    if (request.method() === "DELETE") {
      calendar.members = others;
      return route.fulfill({ status: 204 });
    }
    const phone = `+40${body.phone.replace(/\D/g, "").replace(/^0/, "")}`;
    if (others.some((member) => member.phone === phone)) {
      return route.fulfill({
        status: 409,
        json: { type: "https://courtal.app/problems/already-a-member", title: "x", status: 409 },
      });
    }
    const now = calendar.members.find((member) => member.id === id);
    if (id && !now) return route.fulfill({ status: 404, json: { status: 404 } });
    if (id && isStale(body, now)) {
      return route.fulfill({
        status: 409,
        json: { type: "https://courtal.app/problems/member-changed", title: "x", status: 409 },
      });
    }
    joined += 1;
    const member = { ...next(body, calendar), phone, id: id ?? `member-new-${joined}` };
    calendar.members = [...others, member];
    return route.fulfill({ status: id ? 200 : 201, json: member });
  });
  await page.route("**/api/v1/auth/csrf", (route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/management/schedule?*", async (route) => {
    const query = new URL(route.request().url()).searchParams;
    const [from, to] = [query.get("from")!, query.get("to")!];
    calendar.asked.push(from);
    await calendar.hold;
    if (calendar.down) return route.abort();
    const { courts: columns, bookings, blocks } = calendar.schedule;
    const dates: string[] = [];
    for (
      let day = from;
      day <= to;
      day = new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
    ) {
      dates.push(day);
    }
    const days = dates.flatMap((date) =>
      columns.map(({ id }, index) =>
        calendar.closed && index === 0 && (calendar.closedOn ?? date) === date
          ? { courtId: id, date, hours: [], closedReason: calendar.closed }
          : { courtId: id, date, hours: OPEN, closedReason: null },
      ),
    );
    // Winter in Bucharest: two hours ahead.
    const inRange = ({ startsAt, endsAt }: { startsAt: string; endsAt: string }) => {
      const day = (moment: number) => new Date(moment + 2 * 3_600_000).toISOString().slice(0, 10);
      return from <= day(Date.parse(endsAt) - 1) && day(Date.parse(startsAt)) <= to;
    };
    return route.fulfill({
      json: {
        courts: columns,
        days,
        bookings: [...bookings, ...calendar.elsewhere].filter(inRange),
        blocks: blocks.filter(inRange),
        playersToCall: calendar.schedule.playersToCall,
        cancelled: calendar.schedule.cancelled.filter(inRange),
        playerChanges: calendar.schedule.playerChanges,
        taken: calendar.schedule.taken,
      },
    });
  });

  const problem = (status: number, type: string, more: object = {}) => ({
    status,
    contentType: "application/problem+json",
    body: JSON.stringify({ type: `https://courtal.app/problems/${type}`, title: type, status, ...more }),
  });
  let added = 0;
  const utc = (time: number) => new Date(time).toISOString().replace(".000", "");
  /** Every week up to the last day, or two more for a change. No clock changes in the tests' weeks. */
  const weeksOf = (check: Schemas["BookingWeeksCheck"]) => {
    const start = Date.parse(check.startsAt);
    const last = check.until ? Date.parse(`${check.until}T23:00:00Z`) : start + 14 * 86_400_000;
    const weeks: Schemas["BookingWeek"][] = [];
    for (let time = start; time <= last; time += 7 * 86_400_000) {
      const free = ![...calendar.schedule.bookings, ...calendar.elsewhere].some(
        (one) =>
          one.id !== check.bookingId &&
          one.courtId === check.courtId &&
          Date.parse(one.startsAt) < time + check.lengthMinutes * 60_000 &&
          time < Date.parse(one.endsAt),
      );
      const day = utc(time).slice(0, 10);
      const its = [...calendar.schedule.bookings, ...calendar.elsewhere].find(
        (one) => check.bookingId && one.seriesId && Date.parse(one.startsAt) === time,
      );
      const { cashRon, cardRon, otherRon } = its?.collected ?? NOTHING;
      weeks.push({
        day,
        startsAt: utc(time),
        free,
        open: !calendar.closedDays?.includes(day),
        collectedRon: cashRon + cardRon + otherRon,
      });
    }
    return weeks;
  };

  await page.route("**/api/v1/management/player-changes/seen", (route) => {
    const body = route.request().postDataJSON() as Schemas["SeenPlayerChanges"];
    calendar.changes.push({ call: "POST seen", body });
    if (calendar.refuse) return route.fulfill(problem(calendar.refuse, "x"));
    calendar.schedule.playerChanges = calendar.schedule.playerChanges.filter(
      ({ booking: { id }, at }) => !body.changes.some((one) => one.bookingId === id && one.at === at),
    );
    return route.fulfill({ status: 204 });
  });

  /** The times of a repeating block. No test has the clocks change in between. */
  const timesOf = (input: Schemas["BlockSeriesInput"]) => {
    const times: Schemas["BlockTime"][] = [];
    const step = (input.every === "week" ? 7 : 1) * 86_400_000;
    for (let time = Date.parse(input.startsAt); ; time += step) {
      const day = new Date(time + 2 * 3_600_000).toISOString().slice(0, 10);
      if (day > input.until) return times;
      for (const courtId of input.courtIds) {
        const end = time + input.lengthMinutes * 60_000;
        const held = [...calendar.schedule.bookings, ...calendar.schedule.blocks, ...calendar.elsewhere]
          .filter((one) => one.courtId === courtId)
          .map((one) => [Math.max(time, Date.parse(one.startsAt)), Math.min(end, Date.parse(one.endsAt))])
          .filter(([from, to]) => from < to)
          .sort(([a], [b]) => a - b);
        // The free time around what holds the court, in parts.
        let at = time;
        const add = (from: number, to: number, free: boolean) => {
          if (from < to) times.push({ courtId, day, startsAt: utc(from), endsAt: utc(to), free });
        };
        for (const [from, to] of held) {
          add(at, from, true);
          add(from, to, false);
          at = to;
        }
        add(at, end, true);
      }
    }
  };

  /** Like the backend: one booking or block at a time on a court, and the price from the court and the length. */
  await page.route(/\/api\/v1\/management\/(bookings|blocks)(\/|$)/, async (route) => {
    const request = route.request();
    const [, , , , kind, id, action] = new URL(request.url()).pathname.split("/").map(decodeURIComponent);
    if (request.method() === "GET") {
      const { bookings, cancelled } = calendar.schedule;
      const one = [...bookings, ...calendar.elsewhere, ...cancelled].find((booking) => booking.id === id);
      return route.fulfill(one ? { json: one } : problem(404, "booking-not-found"));
    }
    const body = request.postDataJSON() as (Partial<Booking> & Partial<Block>) | null;
    if (id === "weeks") return route.fulfill({ json: { weeks: weeksOf(request.postDataJSON()) } });
    const series = id === "series" ? timesOf(request.postDataJSON()) : [];
    if (action === "check") return route.fulfill({ json: { times: series } });
    calendar.changes.push({ call: [request.method(), id, action].filter(Boolean).join(" "), body });
    if (calendar.refuse) return route.fulfill(problem(calendar.refuse, "booking-changed"));
    const { schedule } = calendar;
    if (action === "called") {
      schedule.playersToCall = schedule.playersToCall.filter(({ bookingId }) => bookingId !== id);
      return route.fulfill({ status: 204 });
    }
    if (id === "series") {
      const { reason, seriesId } = request.postDataJSON() as Schemas["BlockSeriesInput"];
      const blocks = series
        .filter(({ free }) => free)
        .map(({ courtId, startsAt, endsAt }) => ({
          id: `block-${courtId}-${startsAt}`,
          courtId,
          reason,
          startsAt,
          endsAt,
          lengthMinutes: (Date.parse(endsAt) - Date.parse(startsAt)) / 60_000,
          version: 1,
          seriesId,
        }));
      schedule.blocks = [...schedule.blocks, ...blocks];
      return route.fulfill({ status: 201, json: { blocks, taken: series.filter(({ free }) => !free) } });
    }
    if (id === "weekly") {
      const input = request.postDataJSON() as Schemas["WeeklyBookingsInput"];
      const { customerName, courtId, lengthMinutes, paid, seriesId } = input;
      const courtName = schedule.courts.find((one) => one.id === courtId)!.name;
      const bookings = weeksOf(input)
        .filter(({ day }) => !input.skip?.includes(day))
        .map(({ day, startsAt }) => ({
          ...booking(1, "07:00", "08:00", customerName),
          id: `week-${day}`,
          courtId,
          courtName,
          startsAt,
          endsAt: utc(Date.parse(startsAt) + lengthMinutes * 60_000),
          lengthMinutes,
          paid: Boolean(paid),
          collected: paid ? collect(NOTHING, 120, null) : NOTHING,
          seriesId,
        }));
      schedule.bookings = [...schedule.bookings, ...bookings];
      return route.fulfill({ status: 201, json: { bookings } });
    }
    if (action === "restore-following") {
      const first = schedule.cancelled.find((one) => one.id === id)!;
      const { nextCancelled, ...back } = first;
      schedule.cancelled = schedule.cancelled.filter((one) => one.id !== id);
      const booking = { ...back, status: "confirmed" as const, version: back.version + 1 };
      schedule.bookings = [...schedule.bookings, booking];
      // The week after is taken by now.
      const taken = nextCancelled ? [utc(Date.parse(first.startsAt) + 7 * 86_400_000).slice(0, 10)] : [];
      return route.fulfill({ json: { bookings: [booking], taken } });
    }
    if (action === "restore") {
      const back = schedule.cancelled.find((one) => one.id === id)!;
      const held = schedule.bookings.some(
        (one) => one.courtId === back.courtId && one.startsAt < back.endsAt && back.startsAt < one.endsAt,
      );
      if (held) return route.fulfill(problem(409, "slot-taken"));
      schedule.cancelled = schedule.cancelled.filter((one) => one.id !== id);
      const booking = { ...back, status: "confirmed" as const, version: back.version + 1 };
      schedule.bookings = [...schedule.bookings, booking];
      return route.fulfill({ json: booking });
    }
    const list = (kind === "blocks" ? schedule.blocks : schedule.bookings) as (Booking | Block)[];
    const before = list.find((one) => one.id === id);
    const gone = schedule.cancelled.find((one) => one.id === id);
    if (gone && (body as Schemas["CourtBookingPatch"])?.gaveBack) {
      const settled = { ...gone, paid: false, paidWith: null, collected: NOTHING, version: gone.version + 1 };
      schedule.cancelled = schedule.cancelled.map((one) => (one.id === id ? settled : one));
      return route.fulfill({ json: settled });
    }
    if (id && !before) return route.fulfill(problem(404, "booking-not-found"));
    if (before && body && "version" in body && body.version !== before.version) {
      return route.fulfill(problem(409, kind === "blocks" ? "block-changed" : "booking-changed"));
    }
    const save = (item: Booking | Block) => {
      if (kind === "blocks")
        schedule.blocks = [...schedule.blocks.filter((one) => one.id !== item.id), item as Block];
      else schedule.bookings = [...schedule.bookings.filter((one) => one.id !== item.id), item as Booking];
    };

    if (request.method() === "DELETE") {
      const all = new URL(request.url()).searchParams.get("following") === "true";
      const { seriesId, startsAt } = before as Block;
      schedule.blocks = schedule.blocks.filter(
        (one) => one.id !== id && !(all && one.seriesId === seriesId && one.startsAt >= startsAt),
      );
      return route.fulfill({ status: 204 });
    }
    if (action === "cancel") {
      schedule.bookings = schedule.bookings.filter((one) => one.id !== id);
      const cancelled = {
        ...(before as Booking),
        status: "cancelled" as const,
        version: before!.version + 1,
        changedAt: NOW,
        changedBy: "Ana",
      };
      schedule.cancelled = [...schedule.cancelled, cancelled];
      return route.fulfill({ json: cancelled });
    }

    const { customerPhone, note, ...rest } = body ?? {};
    for (const key of ["version", "following", "skip", "usualPrice", "gaveBack", "gaveBackWith"])
      delete (rest as Record<string, unknown>)[key];
    if (customerPhone && /[^\d +]/.test(customerPhone)) {
      return route.fulfill(
        problem(400, "validation", { errors: [{ field: "customerPhone", message: "x" }] }),
      );
    }
    added += 1;
    const merged = {
      ...(before ?? {
        id: `${kind}-new-${added}`,
        paid: false,
        paidWith: null,
        collected: NOTHING,
        ownPrice: false,
        member: false,
        noShow: false,
        status: "confirmed",
        source: "manual",
        sportId: "tennis",
        seriesId: null,
        customerPhone: null,
        note: null,
        addedAt: NOW,
        addedBy: "Ana",
        changedBy: null,
        changedByPlayer: false,
      }),
      changedAt: before ? NOW : null,
      ...(before && { changedBy: "Ana", changedByPlayer: false }),
      ...rest,
      ...(note !== undefined && { note: note || null }),
      ...(customerPhone !== undefined && {
        customerPhone: customerPhone ? `+40${customerPhone.replace(/\D/g, "").replace(/^0/, "")}` : null,
      }),
      version: (before?.version ?? 0) + 1,
    } as Booking & Block;
    merged.endsAt = new Date(Date.parse(merged.startsAt) + merged.lengthMinutes * 60_000)
      .toISOString()
      .replace(".000", "");
    const court = schedule.courts.find((one) => one.id === merged.courtId)!;
    if (kind === "bookings") {
      merged.courtName = court.name;
      const { usualPrice } = (body ?? {}) as Schemas["CourtBookingPatch"];
      const price = calendar.prices?.prices[0];
      const member = calendar.members.some(({ phone }) => phone === merged.customerPhone);
      const perHour = (member ? price?.memberPerHourRon : price?.perHourRon) ?? 120;
      if (!before || body?.courtId || body?.lengthMinutes || usualPrice)
        merged.priceRon = Math.ceil((perHour * merged.lengthMinutes) / 60);
      if (usualPrice) Object.assign(merged, { ownPrice: false, member });
      const own = (body as { priceRon?: number }).priceRon;
      if (own !== undefined) Object.assign(merged, { priceRon: own, ownPrice: true });
      if (body?.paidWith || body?.paid) {
        merged.collected = collect(merged.collected, merged.priceRon, merged.paidWith);
      } else if (body?.paid === false) merged.collected = NOTHING;
      if ((body as Schemas["CourtBookingPatch"]).gaveBack) {
        merged.collected = collect(NOTHING, merged.priceRon, merged.paidWith);
      }
      merged.paid = sum(merged.collected) > 0 && sum(merged.collected) >= merged.priceRon;
      if (!merged.paid) merged.paidWith = null;
    }
    const clash = [...schedule.bookings, ...schedule.blocks].some(
      (one) =>
        one.id !== merged.id &&
        one.courtId === merged.courtId &&
        Date.parse(one.startsAt) < Date.parse(merged.endsAt) &&
        Date.parse(merged.startsAt) < Date.parse(one.endsAt),
    );
    if (clash) return route.fulfill(problem(409, "slot-taken"));
    save(merged);
    return route.fulfill({ status: before ? 200 : 201, json: merged });
  });

  // Like the backend: a part of the name without its accents, or of the phone number's digits.
  await page.route("**/api/v1/management/bookings/search?*", (route) => {
    const { text } = route.request().postDataJSON() as { text: string };
    calendar.searched.push(text);
    if (calendar.down) return route.abort();
    const plain = (value: string) =>
      value
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase();
    const digits = text.replace(/\D/g, "").replace(/^0/, "");
    const { bookings, cancelled } = calendar.schedule;
    const items = [...bookings, ...calendar.elsewhere, ...cancelled].filter(
      (one) =>
        plain(one.customerName ?? "").includes(plain(text)) ||
        (digits.length > 1 && one.customerPhone?.includes(digits)),
    );
    const limit = Number(new URL(route.request().url()).searchParams.get("limit"));
    return route.fulfill({
      json: { items: items.slice(0, limit), nextCursor: items.length > limit ? String(limit) : null },
    });
  });
  return calendar;
}

type Versioned = { version?: string };

/** Like the backend: a change to something that is no longer as it was read is refused (COURTAL-376). */
const isStale = (sent: Versioned, now: Versioned | undefined) =>
  sent.version !== undefined && now?.version !== sent.version;

/** Another version after each change, for a test that gave it one. */
const next = <T extends Versioned>(sent: T, calendar: Calendar): T =>
  sent.version === undefined ? sent : { ...sent, version: `v${calendar.changes.length}` };

/** The settings' side of the backend: the courts, the hours and how players book (COURTAL-241 and COURTAL-242). */
async function setUpSettings(page: Page, calendar: Calendar) {
  let added = 0;
  const outside = () => ({ count: calendar.outside.length, bookings: calendar.outside });
  await page.route(
    /\/api\/v1\/management\/(opening-hours|closed-days(\/[^/]+)?|booking-rules|whatsapp|app-bookings|about|prices)$/,
    (route) => {
      const request = route.request();
      const [, , , , kind, id] = new URL(request.url()).pathname.split("/");
      const body = request.postDataJSON();
      calendar.changes.push({ call: [request.method(), id ?? kind].join(" "), body });
      if (calendar.refuse)
        return route.fulfill({ status: calendar.refuse, json: { status: calendar.refuse } });
      const { venue } = calendar;
      if (kind === "opening-hours") {
        if (isStale(body, venue.openingHours)) return route.fulfill({ status: 409, json: { status: 409 } });
        venue.openingHours = next(body, calendar);
        return route.fulfill({ json: { openingHours: venue.openingHours, outside: outside() } });
      }
      if (kind === "prices") {
        if (body.version !== venue.prices.version)
          return route.fulfill({ status: 409, json: { status: 409 } });
        const version = `v${calendar.changes.length}`;
        return route.fulfill({ json: (venue.prices = { ...body, version }) });
      }
      if (kind === "booking-rules") {
        if (isStale(body, venue.bookingRules)) return route.fulfill({ status: 409, json: { status: 409 } });
        return route.fulfill({ json: (venue.bookingRules = next(body, calendar)) });
      }
      if (kind === "about") {
        venue.about = body.about.trim() || null;
        return route.fulfill({ json: { about: body.about.trim() } });
      }
      if (kind === "app-bookings") return route.fulfill({ json: (venue.appBookings = body) });
      if (kind === "whatsapp") {
        venue.whatsapp = { ...venue.whatsapp, ...body };
        return route.fulfill({ json: venue.whatsapp });
      }
      if (request.method() === "DELETE") {
        venue.closedDays = venue.closedDays.filter((day) => day.id !== id);
        return route.fulfill({ status: 204 });
      }
      if (id === "reopen") {
        venue.closedDays = venue.closedDays.filter((day) => !body.closedDayIds.includes(day.id));
        return route.fulfill({ status: 204 });
      }
      const { date, until = date, courtId = null, reason = null } = body as Schemas["ClosedDayInput"];
      const closedDays: Schemas["ClosedDay"][] = [];
      for (let day = date; day <= until; day = addDays(day, 1)) {
        added += 1;
        closedDays.push({ id: `closed-${added}`, date: day, courtId, reason });
      }
      venue.closedDays = [...venue.closedDays, ...closedDays];
      return route.fulfill({ status: 201, json: { closedDays, outside: outside() } });
    },
  );
  await page.route(/\/api\/v1\/management\/(courts(\/[^/]+)?|court-order)$/, (route) => {
    const request = route.request();
    const [, , , , kind, id] = new URL(request.url()).pathname.split("/");
    const body = request.postDataJSON() as Schemas["ManagedCourtInput"] & Schemas["CourtOrder"];
    calendar.changes.push({ call: [request.method(), id ?? kind].join(" "), body });
    if (calendar.refuse) return route.fulfill({ status: calendar.refuse, json: { status: calendar.refuse } });
    const { venue } = calendar;
    if (kind === "court-order") {
      venue.courts = body.courtIds.map((one) => venue.courts.find((court) => court.id === one)!);
      return route.fulfill({ json: body });
    }
    if (request.method() === "DELETE") {
      if (calendar.coming) {
        return route.fulfill({
          status: 409,
          json: {
            type: "https://courtal.app/problems/court-has-bookings",
            title: "x",
            status: 409,
            bookingCount: calendar.coming,
            bookings: calendar.schedule.bookings.slice(0, 50),
          },
        });
      }
      venue.courts = venue.courts.filter((court) => court.id !== id);
    } else {
      const now = venue.courts.find((court) => court.id === id);
      if (id && !now) return route.fulfill({ status: 404, json: { status: 404 } });
      if (id && isStale(body, now)) return route.fulfill({ status: 409, json: { status: 409 } });
      added += request.method() === "POST" ? 1 : 0;
      const saved = {
        surface: null,
        indoor: null,
        openingHours: null,
        ...next(body, calendar),
        id: id ?? `court-new-${added}`,
      } as Schemas["ManagedCourt"];
      venue.courts = id
        ? venue.courts.map((court) => (court.id === id ? saved : court))
        : [...venue.courts, saved];
      calendar.schedule.courts = venue.courts.map((court) => ({
        id: court.id,
        name: court.name,
        active: true,
      }));
      return id
        ? route.fulfill({ json: { court: saved, outside: outside() } })
        : route.fulfill({ status: 201, json: saved });
    }
    calendar.schedule.courts = venue.courts.map((court) => ({
      id: court.id,
      name: court.name,
      active: true,
    }));
    return route.fulfill({ status: 204 });
  });
}

/** A booking or a blocked time on the calendar, by the start of what screen readers say for it. */
export const tile = (page: Page, name: RegExp | string) =>
  page
    .getByRole("region")
    .getByRole("button", { name: typeof name === "string" ? new RegExp(`^${name}`) : name });

/** The middle of a time on a court, on the screen, scrolled into view. The day shown is 07:00-23:00. */
export async function spotAt(page: Page, court: number, time: string) {
  const [h, m] = time.split(":").map(Number);
  return page.evaluate(
    ({ court, hour }) => {
      const column = document.querySelectorAll<HTMLElement>("[class*='spots']")[court - 1];
      const scroller = document.querySelector<HTMLElement>("[role='region']")!;
      const top = () => column.getBoundingClientRect().top + ((hour - 7) / 16) * column.clientHeight;
      scroller.scrollTop += top() - window.innerHeight / 2;
      column.scrollIntoView({ inline: "nearest", block: "nearest" });
      return { x: column.getBoundingClientRect().left + 40, y: top() };
    },
    { court, hour: h + m / 60 },
  );
}

/** Waits until something has faded in: its colours are only right then. */
export const fadedIn = (element: Locator) =>
  element.evaluate((el) =>
    Promise.all(el.getAnimations({ subtree: true }).map((animation) => animation.finished)),
  );
