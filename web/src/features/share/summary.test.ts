import { describe, expect, it } from "vitest";

import { messagesFor } from "@/i18n/messages";
import { shareReference } from "@/lib/reference/seed";

import type { Game } from "./game-cache";
import { listJoin, needLine, shareTitle, shortLink, venueLine, whenLine } from "./summary";

const en = { ref: shareReference("en"), t: messagesFor("en").share };
const ro = { ref: shareReference("ro"), t: messagesFor("ro").share };

/** The game from screenshot 10-share: Football 6v6 at Făget, Saturday 5 December at 19:00. */
function kitGame(changes: Partial<Game> = {}): Game {
  return {
    groupId: null,
    lateCancelHours: null,
    id: "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a",
    code: "7KQ2",
    notes: null,
    inviteLink: "https://courtal.app/g/7KQ2",
    status: "scheduled",
    title: "Football 6v6",
    sportId: "football",
    formatId: "6v6",
    positionsEnabled: true,
    levelId: "int",
    cityId: "cluj",
    venue: { id: "faget", name: "Făget Sport Arena" },
    court: "have",
    startsAt: "2026-12-05T17:00:00Z",
    endsAt: "2026-12-05T18:30:00Z",
    candidateDays: [],
    timeWindowIds: [],
    lengthMinutes: 90,
    repeat: "once",
    openToEveryone: false,
    publicPositionIds: [],
    linkJoin: "instant",
    roster: [
      { positionId: "gk", total: 2, filled: 1, players: [] },
      { positionId: "def", total: 4, filled: 1, players: [] },
      { positionId: "mid", total: 2, filled: 0, players: [] },
      { positionId: "fwd", total: 4, filled: 1, players: [] },
    ],
    spotsOpen: 9,
    createdAt: "2026-12-01T09:30:00Z",
    ...changes,
  };
}

describe("the Share sheet's game card", () => {
  it("shows the screenshot's game word for word", () => {
    const game = kitGame();
    expect(whenLine(game, en.ref, en.t, "en", "2026-12-01")).toBe("Saturday 5 Dec, 19:00-20:30");
    expect(venueLine(game, en.ref, en.t)).toBe("Făget Sport Arena, Intermediate");
    expect(needLine(game, en.ref, en.t)).toBe("Need 1 goalkeeper, 3 defenders, 2 midfielders and 3 forwards");
    expect(shortLink(game.inviteLink)).toBe("courtal.app/g/7KQ2");
  });

  it("says today and tomorrow, and names the weekday of repeating games", () => {
    const game = kitGame();
    expect(whenLine(game, en.ref, en.t, "en", "2026-12-05")).toBe("Today, 19:00-20:30");
    expect(whenLine(game, en.ref, en.t, "en", "2026-12-04")).toBe("Tomorrow, 19:00-20:30");
    expect(whenLine(kitGame({ repeat: "weekly" }), en.ref, en.t, "en", "2026-12-01")).toBe(
      "Every Saturday, 19:00-20:30",
    );
    expect(whenLine(kitGame({ repeat: "biweekly" }), en.ref, en.t, "en", "2026-12-01")).toBe(
      "Every other Saturday, 19:00-20:30",
    );
  });

  it("lists the days and times of a Find one later game", () => {
    const game = kitGame({
      court: "find_later",
      venue: { id: null, name: "" },
      startsAt: null,
      endsAt: null,
      candidateDays: ["2026-12-06", "2026-12-05"],
      timeWindowIds: ["evening", "morning"],
    });
    expect(whenLine(game, en.ref, en.t, "en", "2026-12-01")).toBe("Sat and Sun, evening or morning");
    expect(venueLine(game, en.ref, en.t)).toBe("No court yet, Intermediate");
    expect(shareTitle(game, en.ref, en.t)).toBe("Football 6v6, this week");
  });

  it("counts spots when they have no named positions, and says Full", () => {
    const players = (total: number, filled: number) => [{ positionId: null, total, filled, players: [] }];
    expect(needLine(kitGame({ positionsEnabled: false, roster: players(12, 9) }), en.ref, en.t)).toBe(
      "3 spots left",
    );
    expect(needLine(kitGame({ positionsEnabled: false, roster: players(4, 3) }), en.ref, en.t)).toBe(
      "1 spot left",
    );
    expect(needLine(kitGame({ positionsEnabled: false, roster: players(4, 4) }), en.ref, en.t)).toBe("Full");
    // Generic spots, such as padel's sides, are counted the same way.
    const sides = [
      { positionId: "right", total: 2, filled: 1, players: [] },
      { positionId: "left", total: 2, filled: 1, players: [] },
    ];
    expect(needLine(kitGame({ roster: sides }), en.ref, en.t)).toBe("2 spots left");
  });

  it("writes the card in Romanian", () => {
    const game = kitGame({ title: "Fotbal 6v6" });
    expect(whenLine(game, ro.ref, ro.t, "ro", "2026-12-01")).toBe("Sâmbătă 5 dec, 19:00-20:30");
    expect(whenLine(game, ro.ref, ro.t, "ro", "2026-12-05")).toBe("Azi, 19:00-20:30");
    expect(whenLine(kitGame({ repeat: "weekly" }), ro.ref, ro.t, "ro", "2026-12-01")).toBe(
      "În fiecare sâmbătă, 19:00-20:30",
    );
    expect(venueLine(game, ro.ref, ro.t)).toBe("Făget Sport Arena, Mediu");
    expect(needLine(game, ro.ref, ro.t)).toBe("Lipsesc 1 portar, 3 fundași, 2 mijlocași și 3 atacanți");
    const players = [{ positionId: null, total: 4, filled: 3, players: [] }];
    expect(needLine(kitGame({ positionsEnabled: false, roster: players }), ro.ref, ro.t)).toBe(
      "Mai e un loc liber",
    );
    expect(shareTitle(game, ro.ref, ro.t)).toBe("Fotbal 6v6, Sâm 19:00");
  });

  it("joins lists as the prototype does", () => {
    expect(listJoin([], "and")).toBe("");
    expect(listJoin(["a"], "and")).toBe("a");
    expect(listJoin(["a", "b", "c"], "și")).toBe("a, b și c");
  });
});
