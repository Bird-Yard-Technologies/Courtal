import type { Page } from "@playwright/test";

import type { components } from "../src/lib/api/schema";

type Schemas = components["schemas"];
type Booking = Schemas["CourtBooking"];
type Schedule = Schemas["Schedule"];

/*
 * Stands in for the venue calendar's backend, with the approved design's day: the same made-up people at
 * the same times, on Thursday 17 December 2026, and 14:30 on the clock. It keeps what is changed, so the
 * calendar can ask again.
 */

export const TODAY = "2026-12-17";
const NOW = "2026-12-17T12:30:00Z";

const at = (time: string) => new Date(`${TODAY}T${time}:00+02:00`).toISOString().replace(".000", "");

export function booking(
  court: number,
  from: string,
  to: string,
  customerName: string,
  more: Partial<Booking> = {},
): Booking {
  const lengthMinutes = (Date.parse(at(to)) - Date.parse(at(from))) / 60_000;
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
    priceRon: 2 * lengthMinutes,
    paid: true,
    noShow: false,
    status: "confirmed",
    source: "manual",
    version: 1,
    ...more,
  };
}

const OPEN = [{ opensAt: "07:00", closesAt: "23:00" }];

export type Calendar = {
  schedule: Schedule;
  /** The changes the website asked for, such as "PATCH b-2-19:00" with its body. */
  changes: { call: string; body: unknown }[];
  /** The days that were asked for. */
  asked: string[];
  /** Answers the next changes this way, instead of saving them. */
  refuse?: number;
  /** While true, the schedule gets no answer. */
  down?: boolean;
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
        },
      ],
    },
    changes: [],
    asked: [],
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
    whatsapp: { enabled: true, link: null },
  };
  await page.route("**/api/v1/management/venue", (route) => route.fulfill({ json: venue }));
  await page.route("**/api/v1/auth/csrf", (route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/management/schedule?*", (route) => {
    const date = new URL(route.request().url()).searchParams.get("from")!;
    calendar.asked.push(date);
    if (calendar.down) return route.abort();
    const { courts: columns, bookings, blocks } = calendar.schedule;
    const days = columns.map(({ id }) => ({ courtId: id, date, hours: OPEN, closedReason: null }));
    const empty = date !== TODAY;
    return route.fulfill({
      json: { courts: columns, days, bookings: empty ? [] : bookings, blocks: empty ? [] : blocks },
    });
  });

  const refused = (status: number) => ({
    status,
    contentType: "application/problem+json",
    body: JSON.stringify({ type: "https://courtal.app/problems/booking-changed", title: "x", status }),
  });
  await page.route(/\/api\/v1\/management\/(bookings|blocks)\//, async (route) => {
    const request = route.request();
    const [, , , , kind, id, action] = new URL(request.url()).pathname.split("/").map(decodeURIComponent);
    const body = request.postDataJSON() as Partial<Booking> | null;
    calendar.changes.push({ call: [request.method(), id, action].filter(Boolean).join(" "), body });
    if (calendar.refuse) return route.fulfill(refused(calendar.refuse));
    const { schedule } = calendar;
    if (kind === "blocks") {
      schedule.blocks = schedule.blocks.filter((one) => one.id !== id);
      return route.fulfill({ status: 204 });
    }
    const before = schedule.bookings.find((one) => one.id === id)!;
    const after = { ...before, ...body, version: before.version + 1 };
    schedule.bookings =
      action === "cancel"
        ? schedule.bookings.filter((one) => one.id !== id)
        : schedule.bookings.map((one) => (one.id === id ? after : one));
    return route.fulfill({ json: action === "cancel" ? { ...after, status: "cancelled" } : after });
  });
  return calendar;
}
