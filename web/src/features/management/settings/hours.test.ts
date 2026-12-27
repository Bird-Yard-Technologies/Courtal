import { describe, expect, it } from "vitest";

import {
  addBreak,
  choicesFor,
  everyDay,
  hoursText,
  openHours,
  removeBreak,
  sameEveryDay,
  setDay,
  setTime,
  weekdayName,
  type Day,
} from "./hours";

const at = (opensAt: string, closesAt: string) => ({ opensAt, closesAt });
const week: Day[] = (["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const).map((weekday) => ({
  weekday,
  hours: [at("07:00", "23:00")],
}));
const words = { closed: "Closed", differs: "Differs" };

describe("the text", () => {
  it("is one line when every day is the same", () => {
    expect(hoursText(week, words)).toBe("07:00-23:00");
    expect(hoursText(everyDay(week, [at("07:00", "13:00"), at("15:00", "23:00")]), words)).toBe(
      "07:00-13:00, 15:00-23:00",
    );
    expect(hoursText(everyDay(week, []), words)).toBe("Closed");
  });

  it("says that the days differ", () => {
    const sunday = setDay(week, "sun", []);
    expect(sameEveryDay(sunday)).toBe(false);
    expect(hoursText(sunday, words)).toBe("Differs");
  });

  it("names the weekdays", () => {
    expect([weekdayName("mon", "ro"), weekdayName("sun", "en")]).toEqual(["Luni", "Sunday"]);
  });
});

describe("a day", () => {
  it("opens with the hours of the first open day", () => {
    expect(openHours(setDay(week, "mon", []))).toEqual([at("07:00", "23:00")]);
    expect(openHours(everyDay(week, []))).toEqual([at("08:00", "22:00")]);
  });

  it("moves the other end when a time would come after it", () => {
    expect(setTime([at("07:00", "12:00")], 0, "opensAt", "14:00")).toEqual([at("14:00", "24:00")]);
    expect(setTime([at("14:00", "22:00")], 0, "closesAt", "12:00")).toEqual([at("00:00", "12:00")]);
    expect(setTime([at("07:00", "23:00")], 0, "closesAt", "22:00")).toEqual([at("07:00", "22:00")]);
  });

  it("keeps the parts around a break apart", () => {
    const parts = [at("07:00", "13:00"), at("15:00", "23:00")];
    expect(choicesFor(parts, 0).closes.at(-1)).toBe("14:30");
    expect(choicesFor(parts, 1).opens[0]).toBe("13:30");
    expect(choicesFor(parts, 1).closes.at(-1)).toBe("24:00");
  });

  it("gets a break and loses it again", () => {
    const parts = addBreak([at("07:00", "23:00")])!;
    expect(parts).toEqual([at("07:00", "13:00"), at("15:00", "23:00")]);
    expect(removeBreak(parts, 1)).toEqual([at("07:00", "23:00")]);
    expect(addBreak(parts)).toBeNull();
    // An evening only: half an hour in the middle.
    expect(addBreak([at("18:00", "22:00")])).toEqual([at("18:00", "19:30"), at("20:00", "22:00")]);
    expect(addBreak([at("18:00", "19:00")])).toBeNull();
  });
});
