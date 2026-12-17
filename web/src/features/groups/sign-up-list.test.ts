import { describe, expect, it } from "vitest";

import en from "@/i18n/en.json";
import ro from "@/i18n/ro.json";

import { freeSpots, nobodySignedUp, reasonText, type SignUpEntry, type SignUpList } from "./sign-up-list";

const entry = (changes: Partial<SignUpEntry>): SignUpEntry => ({
  membershipId: "m",
  userId: "u",
  firstName: "Ana",
  initial: "A",
  level: null,
  subgroup: null,
  positionId: null,
  place: 1,
  reason: "sign_up_order",
  signedUpAt: "2026-12-15T16:04:00Z",
  ...changes,
});

const list = (changes: Partial<SignUpList> = {}): SignUpList => ({
  gameId: "g",
  groupId: "gr",
  rule: "first_come",
  state: "open",
  opensAt: "2026-12-15T16:00:00Z",
  closesAt: "2026-12-16T18:00:00Z",
  lateAfter: "2026-12-16T20:00:00Z",
  prioritySubgroup: null,
  playing: [entry({ reason: "organiser", signedUpAt: null })],
  reserves: [],
  left: [],
  notThisWeek: [],
  notAnswered: [],
  openPositions: [{ positionId: null, open: 2 }],
  replacements: [],
  ...changes,
});

describe("the reason for a place, for the organiser", () => {
  it("says when someone signed up, in Cluj's time", () => {
    expect(reasonText(entry({}), list(), en.signUpList)).toBe("Signed up at 18:04");
  });

  it("names the subgroup with priority", () => {
    expect(
      reasonText(entry({ reason: "priority_group" }), list({ prioritySubgroup: "b" }), en.signUpList),
    ).toBe("Group B has priority");
    expect(
      reasonText(entry({ reason: "priority_group" }), list({ prioritySubgroup: "a" }), ro.signUpList),
    ).toBe("Grupa A are prioritate");
  });

  it("has a text for every reason in both languages", () => {
    for (const t of [en.signUpList, ro.signUpList]) {
      for (const text of Object.values(t.reasons)) expect(text).toBeTruthy();
    }
    expect(reasonText(entry({ reason: "moved_by_organiser" }), list(), en.signUpList)).toBe("Moved by you");
  });
});

describe("the list", () => {
  it("knows when only the organiser is on it", () => {
    expect(nobodySignedUp(list())).toBe(true);
    expect(nobodySignedUp(list({ reserves: [entry({})] }))).toBe(false);
    expect(nobodySignedUp(list({ playing: [entry({ reason: "organiser" }), entry({})] }))).toBe(false);
  });

  it("offers Find a replacement only after the close, on spots still free", () => {
    expect(freeSpots(list())).toEqual([]);
    expect(freeSpots(list({ state: "decided" }))).toEqual([{ positionId: null, open: 2 }]);
    expect(freeSpots(list({ state: "decided", openPositions: [{ positionId: null, open: 0 }] }))).toEqual([]);
  });
});
