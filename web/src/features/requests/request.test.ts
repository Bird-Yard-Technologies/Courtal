import { describe, expect, it } from "vitest";

import en from "@/i18n/en.json";
import ro from "@/i18n/ro.json";
import { parsePreset } from "@/features/organise/preset";
import { readSeed } from "@/lib/reference/seed";

import { requestsReference } from "./reference";
import {
  cardStatus,
  cityText,
  dayChoiceOf,
  dayChoices,
  daysLabel,
  hourRanges,
  organiseFromRequest,
  requestTitle,
  resultsTitle,
  summary,
  timeLabel,
  whenText,
  whereText,
  withFilter,
  type MatchRequest,
} from "./request";

const seed = readSeed();
const ref = requestsReference("en", seed);
const refRo = requestsReference("ro", seed);
const t = en.requests;
const tRo = ro.requests;

/** Thursday 10 December 2026: the week runs to Wednesday 16. */
const TODAY = "2026-12-10";

const REQUEST: MatchRequest = {
  id: "5d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
  status: "open",
  sportId: "tennis",
  level: 3.4,
  cityId: "cluj",
  distanceKm: 5,
  near: { lat: 46.7712, lng: 23.6236 },
  days: ["2026-12-12", "2026-12-10"],
  perDay: false,
  timeWindowIds: ["evening"],
  hoursByDay: [],
  matchCount: 3,
  createdAt: "2026-12-09T10:00:00Z",
  updatedAt: "2026-12-09T10:00:00Z",
};

const PER_DAY: MatchRequest = {
  ...REQUEST,
  perDay: true,
  timeWindowIds: [],
  hoursByDay: [
    { day: "2026-12-12", hours: seed.HOURS },
    { day: "2026-12-10", hours: [21, 18, 19] },
  ],
};

describe("what a request says about itself", () => {
  it("writes hours as ranges", () => {
    expect(hourRanges([18, 19, 21])).toEqual(["18-20", "21-22"]);
    expect(hourRanges([9])).toEqual(["09-10"]);
    expect(hourRanges([])).toEqual([]);
  });

  it("names the sport and my level, or says I have none", () => {
    expect(requestTitle(REQUEST, ref, t, "en")).toBe("Tennis, level 3.4");
    expect(requestTitle({ ...REQUEST, level: null }, ref, t, "en")).toBe("Tennis, unleveled");
    expect(requestTitle(REQUEST, refRo, tRo, "ro")).toBe("Tenis, nivel 3,4");
    expect(requestTitle({ ...REQUEST, level: null }, refRo, tRo, "ro")).toBe("Tenis, fără nivel");
  });

  it("says when, as the prototype does", () => {
    expect(whenText(REQUEST, ref, t, "en")).toBe("Thu and Sat in the evening");
    expect(whenText({ ...REQUEST, timeWindowIds: ["evening", "morning"] }, ref, t, "en")).toBe(
      "Thu and Sat in the morning or in the evening",
    );
    expect(whenText({ ...REQUEST, timeWindowIds: ["anytime"] }, ref, t, "en")).toBe(
      "Thu and Sat at any time",
    );
    const everyDay = dayChoices(TODAY)[3].days;
    expect(whenText({ ...REQUEST, days: everyDay }, ref, t, "en")).toBe("Any day in the evening");
    expect(whenText(PER_DAY, ref, t, "en")).toBe("Thu 18-20 and 21-22, Sat any time");
    expect(whenText(REQUEST, refRo, tRo, "ro")).toBe("Joi și sâm seara");
  });

  it("says where: a distance with a place, else the city", () => {
    expect(whereText(REQUEST, ref, t)).toBe("within 5 km");
    expect(whereText({ ...REQUEST, near: null }, ref, t)).toBe("in Cluj-Napoca");
  });

  it("names the city on the card, also with a place (COURTAL-320)", () => {
    expect(cityText(REQUEST, ref, t)).toBe("in Cluj-Napoca");
    expect(cityText({ ...REQUEST, near: null }, ref, t)).toBe("in Cluj-Napoca");
  });

  it("sums it up in one line under Finding your match", () => {
    expect(summary(REQUEST, ref, t, "en")).toBe("Tennis, level 3.4. Thu and Sat in the evening, within 5 km");
    expect(summary({ ...REQUEST, level: null, near: null }, ref, t, "en")).toBe(
      "Tennis, unleveled. Thu and Sat in the evening, in Cluj-Napoca",
    );
  });

  it("counts the matches", () => {
    expect(resultsTitle(3, t, "en")).toBe("3 matches");
    expect(resultsTitle(1, t, "en")).toBe("1 match");
    expect(resultsTitle(0, t, "en")).toBe("Still looking");
    expect(resultsTitle(1, tRo, "ro")).toBe("1 meci");
    expect(resultsTitle(3, tRo, "ro")).toBe("3 meciuri");
    expect(resultsTitle(20, tRo, "ro")).toBe("20 de meciuri");
    expect(cardStatus(3, t, "en")).toBe("3 matches, request open");
    expect(cardStatus(1, t, "en")).toBe("1 match, request open");
    expect(cardStatus(0, t, "en")).toBe("Request open, no match yet");
  });

  it("has no middle dot, long dash or exclamation mark in either language", () => {
    for (const texts of [t, tRo]) {
      expect(JSON.stringify(texts)).not.toMatch(/[·—–!]/);
    }
  });
});

describe("the filter bar", () => {
  it("offers today, tomorrow, this weekend and this week, from today", () => {
    expect(dayChoices(TODAY)).toEqual([
      { id: "today", days: ["2026-12-10"] },
      { id: "tomorrow", days: ["2026-12-11"] },
      { id: "weekend", days: ["2026-12-12", "2026-12-13"] },
      {
        id: "week",
        days: [
          "2026-12-10",
          "2026-12-11",
          "2026-12-12",
          "2026-12-13",
          "2026-12-14",
          "2026-12-15",
          "2026-12-16",
        ],
      },
    ]);
    // On a Saturday the weekend is today and tomorrow; on a Sunday, today alone.
    expect(dayChoices("2026-12-12")[2].days).toEqual(["2026-12-12", "2026-12-13"]);
    expect(dayChoices("2026-12-13")[2].days).toEqual(["2026-12-13"]);
    // Across the end of the year.
    expect(dayChoices("2026-12-31")[2].days).toEqual(["2027-01-02", "2027-01-03"]);
  });

  it("names the days by the quick choice they are, else one by one", () => {
    expect(daysLabel(REQUEST, TODAY, ref, t, "en")).toBe("Thu and Sat");
    expect(daysLabel({ ...REQUEST, days: ["2026-12-13", "2026-12-12"] }, TODAY, ref, t, "en")).toBe(
      "This weekend",
    );
    expect(daysLabel({ ...REQUEST, days: ["2026-12-10"] }, TODAY, ref, t, "en")).toBe("Today");
    expect(daysLabel({ ...REQUEST, days: ["2026-12-11"] }, TODAY, ref, t, "en")).toBe("Tomorrow");
    expect(daysLabel({ ...REQUEST, days: dayChoices(TODAY)[3].days }, TODAY, ref, t, "en")).toBe("This week");
    expect(dayChoiceOf(REQUEST, TODAY)).toBeNull();
    // On a Sunday, today alone is "Today", the first that fits.
    expect(dayChoiceOf({ ...REQUEST, days: ["2026-12-13"] }, "2026-12-13")).toBe("today");
  });

  it("names the time", () => {
    expect(timeLabel(REQUEST, ref, t)).toBe("Evening");
    expect(timeLabel({ ...REQUEST, timeWindowIds: ["evening", "morning"] }, ref, t)).toBe(
      "Morning or Evening",
    );
    expect(timeLabel({ ...REQUEST, timeWindowIds: ["anytime"] }, ref, t)).toBe("Any time");
    expect(timeLabel(PER_DAY, ref, t)).toBe("Custom hours");
  });

  it("saves the whole request with one thing changed", () => {
    expect(withFilter(REQUEST, { type: "sport", sportId: "padel" }, TODAY)).toEqual({
      sportId: "padel",
      cityId: "cluj",
      distanceKm: 5,
      near: { lat: 46.7712, lng: 23.6236 },
      days: ["2026-12-10", "2026-12-12"],
      perDay: false,
      timeWindowIds: ["evening"],
      hoursByDay: [],
    });
    expect(withFilter(REQUEST, { type: "time", windowId: "morning" }, TODAY).timeWindowIds).toEqual([
      "morning",
    ]);
    expect(withFilter(REQUEST, { type: "days", days: ["2026-12-13", "2026-12-12"] }, TODAY)).toMatchObject({
      days: ["2026-12-12", "2026-12-13"],
      timeWindowIds: ["evening"],
    });
  });

  it("drops the place when the city changes, and keeps it otherwise", () => {
    expect(withFilter(REQUEST, { type: "city", cityId: "buc" }, TODAY)).toMatchObject({
      cityId: "buc",
      near: null,
    });
    expect(withFilter(REQUEST, { type: "city", cityId: "cluj" }, TODAY).near).toEqual(REQUEST.near);
  });

  it("turns Per day off for a new time or new days", () => {
    expect(withFilter(PER_DAY, { type: "time", windowId: "evening" }, TODAY)).toMatchObject({
      perDay: false,
      timeWindowIds: ["evening"],
      hoursByDay: [],
    });
    expect(withFilter(PER_DAY, { type: "days", days: ["2026-12-11"] }, TODAY)).toMatchObject({
      days: ["2026-12-11"],
      perDay: false,
      timeWindowIds: ["anytime"],
      hoursByDay: [],
    });
    // Another sport keeps the hours.
    expect(withFilter(PER_DAY, { type: "sport", sportId: "padel" }, TODAY)).toMatchObject({
      perDay: true,
      timeWindowIds: [],
      hoursByDay: [
        { day: "2026-12-12", hours: seed.HOURS },
        { day: "2026-12-10", hours: [21, 18, 19] },
      ],
    });
  });

  it("leaves out days that have passed, with their hours", () => {
    const later = "2026-12-11";
    expect(withFilter(REQUEST, { type: "sport", sportId: "padel" }, later).days).toEqual(["2026-12-12"]);
    expect(withFilter(PER_DAY, { type: "sport", sportId: "padel" }, later)).toMatchObject({
      days: ["2026-12-12"],
      hoursByDay: [{ day: "2026-12-12", hours: seed.HOURS }],
    });
  });
});

describe("Organise it yourself", () => {
  it("opens Organise on Find one later with the request's sport, days and times", () => {
    const entry = organiseFromRequest({ ...REQUEST, timeWindowIds: ["evening", "morning"] }, TODAY);
    expect(entry).toBe("organise:find_later:tennis::2026-12-10.2026-12-12:evening.morning");
    expect(parsePreset(entry.slice("organise:".length))).toEqual({
      court: "find_later",
      sportId: "tennis",
      days: ["2026-12-10", "2026-12-12"],
      windows: ["evening", "morning"],
    });
  });

  it("brings the days only for a request with hours per day, and no day that has passed", () => {
    expect(organiseFromRequest(PER_DAY, "2026-12-11")).toBe("organise:find_later:tennis::2026-12-12");
  });
});
