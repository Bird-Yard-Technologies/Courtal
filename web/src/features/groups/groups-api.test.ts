import { describe, expect, it } from "vitest";

import en from "@/i18n/en.json";
import ro from "@/i18n/ro.json";

import { groupLine, membersLine, type GroupSummary } from "./groups-api";

const group = (memberCount: number): GroupSummary => ({
  id: "6b1f0c2e-8a4d-4f3b-9c7e-2d5a8b1c4e6f",
  name: "Volei de joi",
  sportId: "volleyball",
  cityId: "cluj",
  memberCount,
  myRole: "organiser",
  waitingRequests: 0,
});

describe("a group's line", () => {
  it("counts the members in both languages, with Romanian's form for 20 and more", () => {
    expect(membersLine(1, en.groups, "en")).toBe("1 member");
    expect(membersLine(8, en.groups, "en")).toBe("8 members");
    expect(membersLine(8, ro.groups, "ro")).toBe("8 membri");
    expect(membersLine(24, ro.groups, "ro")).toBe("24 de membri");
  });

  it("names the sport, then the members", () => {
    expect(groupLine(group(12), "Volleyball", en.groups, "en")).toBe("Volleyball, 12 members");
  });
});
