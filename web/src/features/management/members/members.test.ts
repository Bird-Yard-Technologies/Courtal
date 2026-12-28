import { describe, expect, it } from "vitest";

import type { CourtMember } from "../calendar/day";
import {
  dayText,
  daysBetween,
  lastDayOf,
  monthsFor,
  matches,
  memberWith,
  offersFor,
  shownOf,
  standingOf,
} from "./members";

const member = (name: string, phone: string, firstDay: string, lastDay: string): CourtMember => ({
  id: name,
  name,
  phone,
  firstDay,
  lastDay,
});
const TODAY = "2026-12-17";
const active = member("Ionescu D.", "+40700000124", "2026-11-01", "2027-04-30");
const ending = member("Ștefan M.", "+40700000125", "2026-06-01", "2026-12-20");
const sooner = member("Ana B.", "+40700000126", "2026-06-01", "2026-12-18");
const ended = member("Radu P.", "+40700000127", "2026-01-01", "2026-12-16");
const coming = member("Vlad T.", "+40700000128", "2027-01-01", "2027-03-31");
const all = [active, ending, sooner, ended, coming];

describe("where a membership stands", () => {
  it("counts its first and last day", () => {
    expect(all.map((one) => standingOf(one, TODAY))).toEqual([
      "active",
      "ending",
      "ending",
      "ended",
      "coming",
    ]);
    expect(standingOf({ ...ended, lastDay: TODAY }, TODAY)).toBe("ending");
    expect(standingOf({ ...coming, firstDay: TODAY }, TODAY)).toBe("active");
    expect(daysBetween(TODAY, "2026-12-20")).toBe(3);
  });
});

describe("the list", () => {
  const names = (shown: "all" | "ending" | "ended", text = "") =>
    shownOf(all, { shown, text, today: TODAY, language: "ro" }).map(({ name }) => name);

  it("is by name, and by last day for those that end soon", () => {
    expect(names("all")).toEqual(["Ana B.", "Ionescu D.", "Radu P.", "Ștefan M.", "Vlad T."]);
    expect(names("ending")).toEqual(["Ana B.", "Ștefan M."]);
    expect(names("ended")).toEqual(["Radu P."]);
  });

  it("finds a name without its accents, and a number however it is written", () => {
    expect(names("all", "stefan")).toEqual(["Ștefan M."]);
    expect(names("all", "0700 000 126")).toEqual(["Ana B."]);
    expect(names("all", "+40 700 000 126")).toEqual(["Ana B."]);
    expect(names("all", "nimeni")).toEqual([]);
    expect(matches(active, "124")).toBe(true);
  });
});

it("adds the months where they belong (COURTAL-378)", () => {
  const months = (first: string, last: string, from = first) =>
    monthsFor(member("Ana", "+40700000101", first, last), from, 1, "2026-12-17");
  expect(monthsFor(null, "2026-12-17", 1, "2026-12-17").lastDay).toBe("2027-01-16");
  // Still running, ended, not started yet, and with another first day.
  expect(months("2026-06-01", "2026-12-20")).toEqual({ firstDay: "2026-06-01", lastDay: "2027-01-20" });
  expect(months("2026-01-01", "2026-12-16")).toEqual({ firstDay: "2026-12-17", lastDay: "2027-01-16" });
  expect(months("2027-01-01", "2027-01-31")).toEqual({ firstDay: "2027-01-01", lastDay: "2027-01-31" });
  expect(months("2026-06-01", "2026-12-20", "2026-12-01").lastDay).toBe("2026-12-31");
});

it("ends some months later, the day before", () => {
  expect(lastDayOf("2026-11-01", 3)).toBe("2027-01-31");
  expect(lastDayOf("2026-12-17", 1)).toBe("2027-01-16");
  expect(lastDayOf("2027-01-31", 1)).toBe("2027-02-27");
  expect(lastDayOf("2026-12-17", 12)).toBe("2027-12-16");
});

it("writes a day with its year", () => {
  expect([dayText("2026-11-01", "ro"), dayText("2026-11-01", "en")]).toEqual(["1 nov 2026", "1 Nov 2026"]);
});

describe("in the booking panel", () => {
  it("offers members while a name or a number is typed", () => {
    expect(offersFor(all, "ion", "")).toEqual([active]);
    expect(offersFor(all, "", "0700 000 127")).toEqual([ended]);
    expect(offersFor(all, "i", "")).toEqual([]);
    expect(offersFor(all, "Ionescu D.", "0700 000 124")).toEqual([]);
    // Another number was typed next to the name: somebody else.
    expect(offersFor(all, "ion", "0711")).toEqual([]);
  });

  it("knows a member by the number", () => {
    expect(memberWith(all, "0700 000 124")).toBe(active);
    expect(memberWith(all, "")).toBeUndefined();
  });
});
