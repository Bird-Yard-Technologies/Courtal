import type { Invite } from "./invite";

/** The contract's example: Football 6v6 at Făget Sport Arena, Saturday 12 December 2026 at 19:00. */
export function footballInvite(changes: Partial<Invite> = {}): Invite {
  return {
    code: "7KQ2",
    notes: null,
    status: "scheduled",
    title: "Football 6v6",
    sportId: "football",
    formatId: "6v6",
    organiserFirstName: "Andrei",
    venueName: "Făget Sport Arena",
    levelId: "int",
    court: "have",
    startsAt: "2026-12-12T17:00:00Z",
    lengthMinutes: 90,
    candidateDays: [],
    timeWindowIds: [],
    positionsEnabled: true,
    linkJoin: "instant",
    openPositions: [
      { positionId: "gk", open: 1 },
      { positionId: "def", open: 3 },
      { positionId: "mid", open: 2 },
      { positionId: "fwd", open: 3 },
    ],
    players: [
      { firstName: "Andrei", positionId: "gk" },
      { firstName: "Vlad", positionId: "def" },
    ],
    myStatus: null,
    gameId: null,
    ...changes,
  };
}

/** A "Find one later" tennis game: Saturday or Sunday, in the evening or the morning. */
export function laterInvite(changes: Partial<Invite> = {}): Invite {
  return footballInvite({
    title: "Tennis doubles",
    sportId: "tennis",
    formatId: "doubles",
    venueName: "",
    court: "find_later",
    startsAt: null,
    candidateDays: ["2026-12-13", "2026-12-12"],
    timeWindowIds: ["evening", "morning"],
    positionsEnabled: false,
    openPositions: [{ positionId: null, open: 3 }],
    players: [{ firstName: "Andrei", positionId: null }],
    ...changes,
  });
}
