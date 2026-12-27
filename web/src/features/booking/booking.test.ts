import { describe, expect, it } from "vitest";

import { messagesFor } from "@/i18n/messages";

import {
  canChange,
  changeableOnce,
  courtEntry,
  daysToChoose,
  dayState,
  firstLength,
  refusalOf,
  refusalText,
  sameTime,
  span,
  timesChanged,
} from "./booking";

const t = messagesFor("en").booking;
const time = (startsAt: string, priceRon: number | null) => ({
  startsAt,
  endsAt: new Date(Date.parse(startsAt) + 3_600_000).toISOString(),
  priceRon,
});

describe("courtEntry", () => {
  const courtBooking = {
    sportIds: ["tennis"],
    rules: {
      slotStepMinutes: 30 as const,
      lengthsMinutes: [60],
      minNoticeMinutes: 60,
      maxDaysAhead: 14,
      cancelNoticeMinutes: 240,
    },
    courtCount: 5,
    coveredCourts: null,
    surfaces: [],
    priceFromRon: 130,
    openingHours: { days: [] },
    about: null,
  };

  it("keeps the sport only when a court can be booked for it", () => {
    expect(courtEntry({ id: "enjoy", courtBooking }, "tennis")).toBe("court:enjoy:tennis");
    expect(courtEntry({ id: "enjoy", courtBooking }, "football")).toBe("court:enjoy");
    expect(courtEntry({ id: "enjoy", courtBooking }, null)).toBe("court:enjoy");
  });
});

describe("the choices", () => {
  it("has today and the days ahead the venue allows, up to two months", () => {
    expect(daysToChoose(14)).toBe(15);
    expect(daysToChoose(0)).toBe(1);
    expect(daysToChoose(365)).toBe(60);
  });

  it("starts on the booking's length, an hour, or the venue's shortest", () => {
    expect(firstLength([60, 90, 120])).toBe(60);
    expect(firstLength([60, 90, 120], 90)).toBe(90);
    expect(firstLength([90, 120], 60)).toBe(90);
  });
});

describe("the times", () => {
  it("shows them in Cluj's time", () => {
    expect(span(time("2026-12-10T17:00:00Z", 130))).toBe("19:00-20:00");
  });

  it("tells a full day from one with nothing to book", () => {
    expect(dayState([])).toBe("none");
    expect(dayState([time("2026-12-10T17:00:00Z", null)])).toBe("taken");
    expect(dayState([time("2026-12-10T17:00:00Z", null), time("2026-12-10T18:00:00Z", 130)])).toBe("free");
  });

  it("knows the booking's own time, however it is written", () => {
    const booking = { startsAt: "2026-12-10T17:00:00.000Z", lengthMinutes: 60 };
    expect(sameTime(booking, { startsAt: "2026-12-10T17:00:00Z" }, 60)).toBe(true);
    expect(sameTime(booking, { startsAt: "2026-12-10T17:00:00Z" }, 90)).toBe(false);
  });
});

describe("refusals", () => {
  it("reads why from the problem and says it in words", () => {
    const refusal = refusalOf({ type: "https://courtal.app/problems/slot-taken", status: 409 });
    expect(refusal).toBe("slot-taken");
    expect(refusalText(refusal, t)).toBe("Someone just took that time. These are still free.");
    expect(timesChanged(refusal)).toBe(true);
    expect(timesChanged("too-many-bookings")).toBe(false);
  });

  it("falls back to trying again", () => {
    expect(refusalOf(undefined)).toBe("");
    expect(refusalText("something-new", t)).toBe(t.failed);
  });
});

describe("canChange", () => {
  it("lasts until the venue's notice, and not for a cancelled one", () => {
    const booking = { status: "confirmed" as const, changeUntil: "2026-12-10T13:00:00Z" };
    expect(canChange(booking, new Date("2026-12-10T12:59:00Z"))).toBe(true);
    expect(canChange(booking, new Date("2026-12-10T13:01:00Z"))).toBe(false);
    expect(canChange({ ...booking, status: "cancelled" }, new Date("2026-12-10T12:00:00Z"))).toBe(false);
  });

  it("is known before booking, from the venue's notice", () => {
    const now = new Date("2026-12-10T13:00:00Z");
    expect(changeableOnce("2026-12-10T17:00:00Z", 240, now)).toBe(true);
    expect(changeableOnce("2026-12-10T16:30:00Z", 240, now)).toBe(false);
    expect(changeableOnce("2026-12-10T16:30:00Z", 0, now)).toBe(true);
  });
});
