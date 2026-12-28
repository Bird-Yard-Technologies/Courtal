import { describe, expect, it } from "vitest";

import { messagesFor } from "@/i18n/messages";

import {
  askLabel,
  calendarUrl,
  heroDate,
  infoGrid,
  mapsUrl,
  pickablePositions,
  playerRows,
  positionLine,
  preferredPick,
  closedNote,
  openCount,
  problemMessage,
  spotOffers,
  showsPicker,
  totalSpots,
  validPick,
  waits,
  whenText,
  type GameDetail,
  type PlayerProfile,
  type PlayerSummary,
  leavingIsLate,
} from "./detail";
import { gameSheetReference } from "./reference";

const en = { ref: gameSheetReference("en"), t: messagesFor("en").gameSheet };
const ro = { ref: gameSheetReference("ro"), t: messagesFor("ro").gameSheet };

const TODAY = "2026-12-10";
const ME = "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63";

const player = (changes: Partial<PlayerSummary>): PlayerSummary => ({
  membershipId: null,
  leftLate: false,
  preferredPositionId: null,
  level: 5.4,
  userId: "5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4",
  firstName: "Cristi",
  initial: "C",
  avatarUrl: null,
  levelId: "adv",
  gamesPlayed: 40,
  positionId: "def",
  organiser: false,
  guest: false,
  ...changes,
});

const VLAD = player({
  userId: "7d8e9f0a-1b2c-4d3e-8f4a-5b6c7d8e9f0a",
  firstName: "Vlad",
  initial: "V",
  avatarUrl: null,
  level: 3.9,
  levelId: "int",
  gamesPlayed: 27,
  positionId: "mid",
  organiser: true,
});

/** Screenshot 15-gamedetail: Vlad's Football 6v6 on Thursday 17 December at 20:30, 3 of 12 open. */
function football(changes: Partial<GameDetail> = {}): GameDetail {
  const players = [
    VLAD,
    player({}),
    ...Array.from({ length: 7 }, (_, i) =>
      player({ userId: `0000000${i}-0000-4000-8000-000000000000`, firstName: `P${i}`, positionId: "mid" }),
    ),
  ];
  return {
    id: "9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c",
    groupId: null,
    signUp: null,
    mySpotOffers: [],
    myAttendance: null,
    myReservePlace: null,
    lateCancelHours: null,
    myLeftLate: false,
    code: "7KQ2WD",
    notes: null,
    status: "scheduled",
    title: "Football 6v6",
    sportId: "football",
    formatId: "6v6",
    positionsEnabled: true,
    levelId: "int",
    venue: { id: "faget", name: "Făget Sport Arena" },
    court: "have",
    startsAt: "2026-12-17T18:30:00Z",
    endsAt: "2026-12-17T20:00:00Z",
    lengthMinutes: 90,
    spotsOpen: 3,
    openPositions: [
      { positionId: "gk", open: 1 },
      { positionId: "def", open: 1 },
      { positionId: "fwd", open: 1 },
    ],
    organiser: VLAD,
    players,
    myStatus: null,
    ...changes,
  };
}

describe("dates", () => {
  it("writes the hero tag and When as the screenshot, in Cluj's time", () => {
    expect(heroDate(football(), en.t, "en", TODAY)).toBe("Thu 17 Dec, 20:30");
    expect(whenText(football(), en.t, "en", TODAY)).toBe("Thursday 17 Dec, 20:30-22:00");
  });

  it("says Today and Tomorrow, as the prototype's dayTag", () => {
    const today = football({ startsAt: "2026-12-10T17:30:00Z", endsAt: "2026-12-10T19:00:00Z" });
    const tomorrow = football({ startsAt: "2026-12-11T17:30:00Z", endsAt: "2026-12-11T19:00:00Z" });
    expect(heroDate(today, en.t, "en", TODAY)).toBe("Today, 19:30");
    expect(whenText(tomorrow, en.t, "en", TODAY)).toBe("Tomorrow, 19:30-21:00");
    expect(whenText(tomorrow, ro.t, "ro", TODAY)).toBe("Mâine, 19:30-21:00");
  });

  it("writes Romanian dates", () => {
    expect(heroDate(football(), ro.t, "ro", TODAY)).toBe("Joi 17 dec, 20:30");
    expect(whenText(football(), ro.t, "ro", TODAY)).toBe("Joi 17 dec, 20:30-22:00");
  });

  it("has no tag for a game without a time, and says the players pick one", () => {
    const later = football({ court: "find_later", startsAt: null, endsAt: null });
    expect(heroDate(later, en.t, "en", TODAY)).toBe("");
    expect(whenText(later, en.t, "en", TODAY)).toBe("Players pick a time");
  });
});

describe("closedNote", () => {
  it("offers no asking again after the organiser said no", () => {
    expect(closedNote(football(), en.t)).toBeNull();
    const refused = football({ turnedDown: true });
    expect(closedNote(refused, en.t)).toBe("You cannot ask to join this game again.");
    expect(showsPicker(refused, en.t)).toBe(false);
  });
});

describe("infoGrid", () => {
  it("has When, Format, Level and Spots open, as the screenshot", () => {
    expect(infoGrid(football(), en.ref, en.t, "en", TODAY).map((i) => [i.label, i.value])).toEqual([
      ["When", "Thursday 17 Dec, 20:30-22:00"],
      ["Format", "Football 6v6"],
      ["Level", "Intermediate"],
      ["Spots open", "3 of 12"],
    ]);
  });

  it("counts every spot: the players in the game and the free ones", () => {
    expect(totalSpots(football())).toBe(12);
  });

  it("is in Romanian", () => {
    expect(infoGrid(football(), ro.ref, ro.t, "ro", TODAY).map((i) => i.label)).toEqual([
      "Când",
      "Format",
      "Nivel",
      "Locuri libere",
    ]);
  });
});

describe("the position picker and the main button", () => {
  it("lists the positions with a free spot, as the screenshot, and the full ones to wait for", () => {
    const game = football({ openPositions: [...football().openPositions, { positionId: "mid", open: 0 }] });
    expect(pickablePositions(game, en.ref)).toEqual([
      { positionId: "gk", label: "Goalkeeper", open: 1 },
      { positionId: "def", label: "Defender", open: 1 },
      { positionId: "fwd", label: "Forward", open: 1 },
      { positionId: "mid", label: "Midfielder", open: 0 },
    ]);
    // Without a time yet there is nothing to wait for (COURTAL-424).
    expect(pickablePositions({ ...game, startsAt: null }, en.ref).map((p) => p.positionId)).toEqual([
      "gk",
      "def",
      "fwd",
    ]);
  });

  it("asks for a position first, then names it", () => {
    expect(askLabel(football(), null, en.ref, en.t)).toEqual({
      label: "Pick a position first",
      ready: false,
    });
    expect(askLabel(football(), "gk", en.ref, en.t)).toEqual({
      label: "Ask to join as goalkeeper",
      ready: true,
    });
    expect(askLabel(football(), "def", ro.ref, ro.t).label).toBe("Cere să intri ca fundaș");
  });

  it("has no picker in a game without positions", () => {
    const tennis = football({ positionsEnabled: false, openPositions: [{ positionId: null, open: 1 }] });
    expect(showsPicker(tennis, en.t)).toBe(false);
    expect(pickablePositions(tennis, en.ref)).toEqual([]);
    expect(askLabel(tennis, null, en.ref, en.t)).toEqual({ label: "Ask to join", ready: true });
  });

  it("hides the picker once you have asked", () => {
    expect(showsPicker(football(), en.t)).toBe(true);
    expect(showsPicker(football({ myStatus: "requested" }), en.t)).toBe(false);
    expect(showsPicker(football({ myStatus: "accepted" }), en.t)).toBe(false);
  });

  it("says why a game takes no requests, and hides the picker then", () => {
    expect(closedNote(football(), en.t)).toBeNull();
    const closed: [Parameters<typeof football>[0], string][] = [
      [{ status: "cancelled" }, "This game was cancelled."],
      [{ status: "finished" }, "This game has already happened."],
      [{ spotsOpen: 0, openPositions: [] }, "This game is full."],
      [{ startsAt: null, endsAt: null }, "This game has no time yet. Ask the organiser for the invite link."],
    ];
    for (const [changes, note] of closed) {
      expect(closedNote(football(changes), en.t)).toBe(note);
      expect(showsPicker(football(changes), en.t)).toBe(false);
    }
    // Cancelled comes first: a cancelled game that was full says it was cancelled.
    expect(closedNote(football({ status: "cancelled", spotsOpen: 0 }), ro.t)).toBe("Meciul a fost anulat.");
  });

  it("counts the open spots of a position in both languages", () => {
    expect([1, 2, 20].map((n) => openCount(n, en.t, "en"))).toEqual(["1 open", "2 open", "20 open"]);
    expect([1, 2, 20].map((n) => openCount(n, ro.t, "ro"))).toEqual(["1 liber", "2 libere", "20 libere"]);
  });

  it("waits for a pick that filled up, instead of asking (COURTAL-424)", () => {
    const full = football({
      openPositions: [
        { positionId: "gk", open: 0 },
        { positionId: "def", open: 1 },
      ],
    });
    expect(validPick(full, "gk", en.ref)).toBe("gk");
    expect(askLabel(full, "gk", en.ref, en.t)).toEqual({
      label: "Wait for a spot as goalkeeper",
      ready: true,
    });
    expect(waits(full, "def")).toBe(false);
    expect(askLabel(full, "def", en.ref, en.t).label).toBe("Ask to join as defender");
    // With no time yet it cannot be waited for, so the pick is forgotten.
    expect(validPick({ ...full, startsAt: null }, "gk", en.ref)).toBeNull();
  });

  it("waits for a spot of a full game, outside a group and before you have a place (COURTAL-424)", () => {
    const full = football({
      spotsOpen: 0,
      positionsEnabled: false,
      openPositions: [{ positionId: null, open: 0 }],
    });
    expect(waits(full, null)).toBe(true);
    expect(askLabel(full, null, en.ref, en.t)).toEqual({ label: "Wait for a spot", ready: true });
    expect(closedNote(full, en.t)).toBe("This game is full.");
    for (const changes of [
      { myStatus: "reserve" },
      { myStatus: "organiser" },
      { turnedDown: true },
      { status: "cancelled" },
      { startsAt: null },
      { groupId: "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f" },
      { openPositions: [] },
    ] as Partial<GameDetail>[])
      expect(waits({ ...full, ...changes }, null)).toBe(false);
  });
});

describe("calendarUrl", () => {
  const url = `/api/v1/games/${football().id}/calendar.ics`;

  it("is there for the organiser and for players with a spot", () => {
    expect(calendarUrl(football({ myStatus: "accepted" }))).toBe(url);
    expect(calendarUrl(football({ myStatus: "organiser" }))).toBe(url);
  });

  it("is not there without a spot, without a time, or for a game that is off", () => {
    for (const myStatus of [null, "requested", "reserve", "signed_up", "to_confirm"] as const) {
      expect(calendarUrl(football({ myStatus })), String(myStatus)).toBeNull();
    }
    expect(calendarUrl(football({ myStatus: "accepted", startsAt: null }))).toBeNull();
    expect(calendarUrl(football({ myStatus: "accepted", status: "cancelled" }))).toBeNull();
    expect(
      calendarUrl(football({ myStatus: "organiser", status: "finished" as GameDetail["status"] })),
    ).toBeNull();
  });
});

describe("preferredPick", () => {
  const sports = (preferredPositionId: string | null) => [
    { sportId: "padel", levelId: null, preferredPositionId: "left" },
    { sportId: "football", levelId: null, preferredPositionId },
  ];
  const openPositions = [
    { positionId: "gk", open: 1 },
    { positionId: "def", open: 0 },
  ];

  it("is the position you prefer in the game's sport, when it is open", () => {
    expect(preferredPick(football({ openPositions }), sports("gk"), en.ref)).toBe("gk");
    expect(preferredPick(football({ openPositions }), sports(null), en.ref)).toBeNull();
    expect(preferredPick(football({ openPositions }), [], en.ref)).toBeNull();
  });

  it("is nothing when the position is full or the game has no positions", () => {
    expect(preferredPick(football({ openPositions }), sports("def"), en.ref)).toBeNull();
    expect(
      preferredPick(football({ openPositions, positionsEnabled: false }), sports("gk"), en.ref),
    ).toBeNull();
    // A group's game lists full positions too: waiting for one is yours to choose.
    const signUp = { state: "open" } as GameDetail["signUp"];
    expect(preferredPick(football({ openPositions, signUp }), sports("def"), en.ref)).toBeNull();
  });
});

describe("playerRows", () => {
  it("shows the organiser, then the players with level, games and position", () => {
    const [vlad, cristi] = playerRows(football(), ME, en.ref, en.t, "en");
    expect(vlad).toMatchObject({
      name: "Vlad, organiser",
      tone: "organiser",
      sub: "Level 3.9, 27 games",
      position: "Midfielder",
      opens: "player",
    });
    expect(cristi).toMatchObject({
      name: "Cristi",
      tone: "player",
      sub: "Level 5.4, 40 games",
      position: "Defender",
    });
  });

  it("shows you as You, opening your Profile", () => {
    const game = football({ players: [VLAD, player({ userId: ME, firstName: "Iarina", initial: "I" })] });
    expect(playerRows(game, ME, en.ref, en.t, "en")[1]).toMatchObject({
      name: "You",
      tone: "you",
      opens: "you",
    });
  });

  it("shows a player with no level for the sport as Unleveled (decision D7)", () => {
    const game = football({ players: [VLAD, player({ level: null, levelId: null, gamesPlayed: 1 })] });
    expect(playerRows(game, ME, en.ref, en.t, "en")[1].sub).toBe("Unleveled, 1 game");
  });

  it("does not count what a player set before the surveys as a level (decision D24)", () => {
    const game = football({ players: [VLAD, player({ level: null, levelId: "adv" })] });
    expect(playerRows(game, ME, en.ref, en.t, "en")[1].sub).toBe("Unleveled, 40 games");
    expect(playerRows(game, ME, ro.ref, ro.t, "ro")[1].sub).toBe("Fără nivel, 40 de meciuri");
  });

  it("shows a level of 0, the bottom of the scale, as a level", () => {
    const game = football({ players: [VLAD, player({ level: 0 })] });
    expect(playerRows(game, ME, en.ref, en.t, "en")[1].sub).toBe("Level 0.0, 40 games");
  });

  it("shows a friend added by name without level or games, and does not open a profile", () => {
    const game = football({
      players: [
        VLAD,
        player({
          userId: null,
          firstName: "Bogdan",
          level: null,
          levelId: null,
          gamesPlayed: 0,
          guest: true,
        }),
      ],
    });
    expect(playerRows(game, ME, en.ref, en.t, "en")[1]).toMatchObject({ sub: "", opens: "none" });
  });

  it("shows no position in a game without positions", () => {
    const game = football({ positionsEnabled: false, players: [player({ positionId: null })] });
    expect(playerRows(game, ME, en.ref, en.t, "en")[0].position).toBe("");
  });

  it("counts games in Romanian", () => {
    const game = football({ players: [player({ gamesPlayed: 20 }), player({ gamesPlayed: 3 })] });
    expect(playerRows(game, ME, ro.ref, ro.t, "ro").map((r) => r.sub)).toEqual([
      "Nivel 5,4, 20 de meciuri",
      "Nivel 5,4, 3 meciuri",
    ]);
  });
});

describe("the player sheet", () => {
  const profile = (changes: Partial<PlayerProfile> = {}): PlayerProfile => ({
    userId: "5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4",
    firstName: "Cristi",
    initial: "C",
    avatarUrl: null,
    sportId: "football",
    levelId: "adv",
    gamesPlayed: 40,
    blockedByMe: false,
    preferredPositionId: "def",
    ...changes,
  });

  it("says where they usually play, as the prototype", () => {
    expect(positionLine(profile(), en.ref, en.t, "en")).toBe("Usually plays defender");
    expect(positionLine(profile(), ro.ref, ro.t, "ro")).toBe("De obicei joacă fundaș");
  });

  it("counts their games when they have no position", () => {
    expect(positionLine(profile({ preferredPositionId: null }), en.ref, en.t, "en")).toBe(
      "40 games on Courtal",
    );
    expect(positionLine(profile({ preferredPositionId: null, gamesPlayed: 1 }), en.ref, en.t, "en")).toBe(
      "1 game on Courtal",
    );
  });
});

describe("helpers", () => {
  it("searches Google Maps for the venue in Cluj-Napoca", () => {
    expect(mapsUrl("Făget Sport Arena")).toBe(
      "https://www.google.com/maps/search/?api=1&query=F%C4%83get%20Sport%20Arena%2C%20Cluj-Napoca",
    );
  });

  it("explains why joining failed", () => {
    expect(problemMessage("https://courtal.app/problems/position-full", "x", en.t)).toBe(
      "That position just filled up. Pick another one.",
    );
    expect(problemMessage("https://courtal.app/problems/request-declined", "x", en.t)).toBe(
      "You cannot ask to join this game again.",
    );
    expect(problemMessage(undefined, "Fallback", en.t)).toBe("Fallback");
    // Nothing to say: the sheet loads the game again and shows how things are.
    expect(problemMessage("https://courtal.app/problems/already-joined", "x", en.t)).toBeNull();
    expect(problemMessage("https://courtal.app/problems/nothing-to-cancel", "x", en.t)).toBeNull();
  });
});

describe("a game of your group (COURTAL-162)", () => {
  const signUp = {
    state: "open" as const,
    opensAt: "2026-12-15T16:00:00Z",
    closesAt: "2026-12-16T18:00:00Z",
    lateAfter: "2026-12-16T20:00:00Z",
    prioritySubgroup: null,
    myPositionId: null,
    myReason: null,
    belowMinimum: null,
  };
  const group = (changes: Partial<GameDetail> = {}) =>
    football({
      groupId: "6b1f0c2e-8a4d-4f3b-9c7e-2d5a8b1c4e6f",
      signUp,
      myStatus: null,
      openPositions: [
        { positionId: "gk", open: 0 },
        { positionId: "def", open: 2 },
      ],
      ...changes,
    });

  it("lets you sign up for a full position too, where you wait among its reserves", () => {
    expect(pickablePositions(group(), en.ref).map((p) => p.positionId)).toEqual(["gk", "def"]);
    // Signing up is the group's own: nobody waits for a spot there (COURTAL-424).
    expect(waits(group(), "gk")).toBe(false);
  });

  it("asks for a position before you answer, or after Not this week, but not before sign-up opens", () => {
    expect(showsPicker(group(), en.t)).toBe(true);
    expect(showsPicker(group({ myStatus: "declined_week" }), en.t)).toBe(true);
    expect(showsPicker(group({ myStatus: "signed_up" }), en.t)).toBe(false);
    expect(showsPicker(group({ signUp: { ...signUp, state: "not_open" } }), en.t)).toBe(false);
  });

  it("counts leaving as late after the group's late time", () => {
    expect(leavingIsLate(group(), Date.parse("2026-12-16T19:59:00Z"))).toBe(false);
    expect(leavingIsLate(group(), Date.parse("2026-12-16T20:00:00Z"))).toBe(true);
    expect(leavingIsLate(football(), Date.parse("2026-12-30T20:00:00Z"))).toBe(false);
  });

  it("counts leaving as late within a game's own late time, outside a group (COURTAL-192)", () => {
    const game = football({ lateCancelHours: 6 });
    const start = Date.parse(game.startsAt!);
    expect(leavingIsLate(game, start - 6 * 3_600_000 - 60_000)).toBe(false);
    expect(leavingIsLate(game, start - 6 * 3_600_000)).toBe(true);
    expect(leavingIsLate(football({ lateCancelHours: null }), start)).toBe(false);
  });
});

describe("spots offered to you (COURTAL-164)", () => {
  const offer = (id: string) =>
    ({
      id,
      gameId: "g",
      title: "Volleyball 6v6",
      sportId: "volleyball",
      venue: { id: "unirea", name: "Baza Sportivă Unirea" },
      startsAt: "2026-12-17T18:00:00Z",
      positionId: null,
      wave: 1,
      nextWaveAt: null,
      expiresAt: "2026-12-17T18:00:00Z",
    }) as GameDetail["mySpotOffers"][number];
  const withOffers = (ids: string[]) => ({ mySpotOffers: ids.map(offer) }) as unknown as GameDetail;

  it("shows the offers and that one can be taken", () => {
    expect(spotOffers(withOffers(["a"]), false, [], [])).toEqual({ offers: [offer("a")], offering: true });
  });

  it("leaves out an offer someone else took", () => {
    expect(spotOffers(withOffers(["a", "b"]), false, ["a"], []).offers.map((o) => o.id)).toEqual(["b"]);
    expect(spotOffers(withOffers(["a"]), false, ["a"], []).offering).toBe(false);
    // Two free spots of one position are one card.
    expect(spotOffers(withOffers(["a", "b"]), false, [], []).offers.map((o) => o.id)).toEqual(["a"]);
  });

  it("keeps an offer that ended, without anything to take", () => {
    expect(spotOffers(withOffers(["a"]), false, [], [offer("a")])).toEqual({
      offers: [offer("a")],
      offering: false,
    });
    // Also once the game no longer lists it.
    const gone = { ...offer("a"), gameId: "g" };
    expect(
      spotOffers({ id: "g", mySpotOffers: [] } as unknown as GameDetail, false, [], [gone]).offers,
    ).toEqual([gone]);
  });

  it("has none in an answer without the field", () => {
    expect(spotOffers({} as GameDetail, false, [], [])).toEqual({ offers: [], offering: false });
  });

  it("shows the organiser none", () => {
    expect(spotOffers(withOffers(["a"]), true, [], []).offers).toEqual([]);
  });
});
