import { describe, expect, it } from "vitest";

import { daysText, draftOfPrice, newDraft, ruleOf, season, WEEK } from "./prices";

const draft = { ...newDraft([{ opensAt: "07:00", closesAt: "23:00" }]), price: "150" };

describe("a price that was typed", () => {
  it("is for every court and day, all year, until something else is chosen", () => {
    expect(ruleOf(draft, false)).toEqual({
      courtIds: [],
      weekdays: WEEK,
      fromTime: "07:00",
      toTime: "23:00",
      firstDay: null,
      lastDay: null,
      perHourRon: 150,
      memberPerHourRon: null,
    });
  });

  it("goes back and forth without changing", () => {
    const rule = ruleOf(
      { ...draft, member: "130 lei", firstDay: "2027-05-01", courtIds: ["a"], weekdays: ["sun", "sat"] },
      true,
    );
    expect(rule).toMatchObject({ memberPerHourRon: 130, weekdays: ["sat", "sun"], courtIds: ["a"] });
    if ("wrong" in rule) throw new Error();
    expect(ruleOf(draftOfPrice(rule), true)).toEqual(rule);
  });

  it("says every field that is not right", () => {
    expect(
      ruleOf(
        { ...draft, price: "", member: "x", weekdays: [], firstDay: "2027-05-02", lastDay: "2027-05-01" },
        true,
      ),
    ).toEqual({ wrong: ["price", "member", "days", "season", "courts"] });
  });

  it("forgets the ticked courts when it is for all of them", () => {
    expect(ruleOf({ ...draft, courtIds: ["a"] }, false)).toMatchObject({ courtIds: [] });
  });
});

describe("a price in words", () => {
  it("puts the days in a few words", () => {
    expect(daysText(WEEK, "În fiecare zi", "ro")).toBe("În fiecare zi");
    expect(daysText(["mon", "tue", "wed", "thu", "fri"], "", "ro")).toBe("Luni-Vineri");
    expect(daysText(["sat", "sun"], "", "ro")).toBe("Sâmbătă, Duminică");
    expect(daysText(["mon", "wed", "thu", "fri", "sun"], "", "en")).toBe("Monday, Wednesday-Friday, Sunday");
  });

  it("says when it counts, with the year", () => {
    expect(season({ firstDay: null, lastDay: null }, "ro")).toBeNull();
    expect(season({ firstDay: "2027-05-01", lastDay: "2027-10-31" }, "ro")).toEqual({
      kind: "between",
      first: "1 mai 2027",
      last: "31 oct 2027",
    });
    expect(season({ firstDay: null, lastDay: "2027-10-31" }, "en")?.kind).toBe("until");
  });
});
