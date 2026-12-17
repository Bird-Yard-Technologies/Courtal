import { describe, expect, it } from "vitest";

import en from "@/i18n/en.json";
import ro from "@/i18n/ro.json";

import {
  CLOCK,
  RULES,
  settingsToSave,
  subgroupsToSave,
  timesInOrder,
  type SignUpSettings,
  MIN_PLAYERS,
  withMinPlayers,
} from "./sign-up";

/** The defaults of `createGroup`. */
const settings = (changes: Partial<SignUpSettings> = {}): SignUpSettings => ({
  rule: "first_come",
  lastAfterLateCancel: false,
  opensAt: { daysBefore: 2, time: "18:00" },
  closesAt: { daysBefore: 1, time: "20:00" },
  lateAfter: { daysBefore: 1, time: "22:00" },
  waveMinutes: 60,
  lastWave: "nobody",
  ...changes,
});

describe("the three times", () => {
  it("are in order when sign-up opens, then closes, then cancelling turns late", () => {
    expect(timesInOrder(settings())).toBe(true);
    expect(
      timesInOrder(
        settings({ closesAt: { daysBefore: 0, time: "10:00" }, lateAfter: { daysBefore: 0, time: "12:00" } }),
      ),
    ).toBe(true);
  });

  it("are refused out of order, or equal", () => {
    expect(timesInOrder(settings({ opensAt: { daysBefore: 1, time: "21:00" } }))).toBe(false);
    expect(timesInOrder(settings({ lateAfter: { daysBefore: 1, time: "20:00" } }))).toBe(false);
    expect(timesInOrder(settings({ closesAt: { daysBefore: 0, time: "08:00" } }))).toBe(false);
  });

  it("are picked from every half hour of the day", () => {
    expect(CLOCK).toHaveLength(48);
    expect(CLOCK[0]).toBe("00:00");
    expect(CLOCK[39]).toBe("19:30");
  });
});

describe("what is saved", () => {
  it("sends the subgroup count only with Take turns by group, and the other group only when it is asked", () => {
    expect(settingsToSave(settings({ subgroupCount: 3 }))).not.toHaveProperty("subgroupCount");
    expect(settingsToSave(settings({ rule: "rotation", subgroupCount: 3 }))).toMatchObject({
      subgroupCount: 3,
    });
    expect(settingsToSave(settings({ rule: "rotation" }))).toMatchObject({ subgroupCount: 2 });
    expect(settingsToSave(settings({ lastWaveGroupId: "g2" }))).not.toHaveProperty("lastWaveGroupId");
    expect(settingsToSave(settings({ lastWave: "other_group", lastWaveGroupId: "g2" }))).toMatchObject({
      lastWaveGroupId: "g2",
    });
  });

  it("keeps the minimum to play as it was", () => {
    expect(settingsToSave(settings({ minPlayers: 10 }))).toMatchObject({ minPlayers: 10 });
  });

  it("leaves out members whose subgroup no longer exists", () => {
    expect(subgroupsToSave({ m1: "a", m2: "c", m3: null, m4: "b" }, 2)).toEqual([
      { memberId: "m1", subgroup: "a" },
      { memberId: "m4", subgroup: "b" },
    ]);
  });
});

describe("the rules' texts", () => {
  it("have a name and a one-line note in both languages", () => {
    for (const rule of RULES) {
      for (const t of [en.groups, ro.groups]) {
        expect(t.rules[rule], rule).toBeTruthy();
        expect(t.ruleNotes[rule], rule).toBeTruthy();
      }
    }
  });
});

describe("the minimum to play (COURTAL-193)", () => {
  const base = settingsToSave({
    rule: "first_come",
    lastAfterLateCancel: false,
    opensAt: { daysBefore: 2, time: "18:00" },
    closesAt: { daysBefore: 1, time: "20:00" },
    lateAfter: { daysBefore: 1, time: "22:00" },
    waveMinutes: 60,
    lastWave: "nobody",
  });

  it("offers 2 to 14 players", () => {
    expect(MIN_PLAYERS[0]).toBe(2);
    expect(MIN_PLAYERS.at(-1)).toBe(14);
  });

  it("sends the minimum when set, and leaves it out for none", () => {
    expect(settingsToSave(withMinPlayers(base, 10)).minPlayers).toBe(10);
    const none = settingsToSave(withMinPlayers(withMinPlayers(base, 10), null));
    expect("minPlayers" in none).toBe(false);
  });
});
