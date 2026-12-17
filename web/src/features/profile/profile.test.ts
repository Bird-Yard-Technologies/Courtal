import { describe, expect, it } from "vitest";

import type { PlayerLevel } from "@/features/level/level";
import { messagesFor } from "@/i18n/messages";

import {
  badgesEarned,
  badgeView,
  dayMonth,
  gamesPlayedText,
  historyRow,
  joinedRow,
  levelRows,
  organisedRow,
  positionRows,
  sportsToAdd,
  type Badge,
  type HistoryGame,
  type MyGame,
  type MySport,
  type MyStats,
  withPosition,
  withSport,
} from "./profile";
import { profileReference } from "./reference";

const en = { ref: profileReference("en"), t: messagesFor("en").profile };
const ro = { ref: profileReference("ro"), t: messagesFor("ro").profile };

/** The kit's sample profile (screenshot 19-profile). */
const SPORTS: MySport[] = [
  { sportId: "padel", levelId: "beg", preferredPositionId: null },
  { sportId: "tennis", levelId: "int", preferredPositionId: null },
  { sportId: "football", levelId: "beg", preferredPositionId: "def" },
];
const STATS: MyStats = {
  gamesPlayed: 5,
  organised: 2,
  newPlayers: 9,
  sports: [
    { sportId: "tennis", levelId: "int", gamesPlayed: 3 },
    { sportId: "football", levelId: "beg", gamesPlayed: 1 },
    { sportId: "padel", levelId: "beg", gamesPlayed: 1 },
  ],
};

describe("profile reference", () => {
  it("has every sport and the three levels in the seed's order, and city names", () => {
    expect(en.ref.sports.map((s) => s.id)).toEqual([
      "tennis",
      "football",
      "volleyball",
      "padel",
      "basketball",
    ]);
    expect(en.ref.levels.map((l) => l.label)).toEqual(["Beginner", "Intermediate", "Advanced"]);
    expect(ro.ref.levels.map((l) => l.id)).toEqual(["beg", "int", "adv"]);
    expect(en.ref.cities.cluj).toBe("Cluj-Napoca");
  });
});

describe("the preferred position (COURTAL-195)", () => {
  it("has the positions of each sport that has them, over all its formats", () => {
    const ids = (sportId: string) => en.ref.positions[sportId]?.map((position) => position.id);
    expect(ids("tennis")).toBeUndefined();
    expect(ids("football")).toEqual(["gk", "def", "mid", "fwd"]);
    expect(ids("volleyball")).toEqual(["setter", "outside", "middle", "opp"]);
    expect([...ids("padel")].sort()).toEqual(["left", "right"]);
    expect(ids("basketball")).toEqual(["guard", "bfwd", "center"]);
    expect(ro.ref.positions.football[0].label).toBe("Portar");
  });

  it("lists your sports that have positions, with the one you prefer", () => {
    expect(positionRows(SPORTS, STATS, en.ref, en.t)).toEqual([
      { sportId: "football", sport: "Football", position: "Defender" },
      { sportId: "padel", sport: "Padel", position: "No preference" },
    ]);
    // A sport you played but did not add is there too, as on the Level card.
    expect(positionRows([], STATS, en.ref, en.t).map((row) => row.sportId)).toEqual(["football", "padel"]);
    expect(positionRows([], undefined, en.ref, en.t)).toEqual([]);
  });

  it("changes one sport and leaves the others as they are", () => {
    expect(withPosition(SPORTS, "padel", "left")).toEqual([
      { sportId: "padel", levelId: "beg", preferredPositionId: "left" },
      SPORTS[1],
      SPORTS[2],
    ]);
    expect(withPosition(SPORTS, "football", null)[2].preferredPositionId).toBeNull();
    expect(withPosition([], "padel", "left")).toEqual([
      { sportId: "padel", levelId: null, preferredPositionId: "left" },
    ]);
  });

  it("adds a sport once, and never clears the position of one that is there", () => {
    expect(withSport(SPORTS, "football")).toEqual(SPORTS);
    expect(withSport(SPORTS, "volleyball").at(-1)).toEqual({
      sportId: "volleyball",
      levelId: null,
      preferredPositionId: null,
    });
  });
});

describe("gamesPlayedText", () => {
  it("counts games in both languages", () => {
    expect(gamesPlayedText(0, en.t, "en")).toBe("No games yet");
    expect(gamesPlayedText(1, en.t, "en")).toBe("1 game played");
    expect(gamesPlayedText(3, en.t, "en")).toBe("3 games played");
    expect(gamesPlayedText(1, ro.t, "ro")).toBe("1 meci jucat");
    expect(gamesPlayedText(3, ro.t, "ro")).toBe("3 meciuri jucate");
    expect(gamesPlayedText(21, ro.t, "ro")).toBe("21 de meciuri jucate");
  });
});

const BAND = { from: 3, name: "Intermediate", description: "You control most situations." };
const TENNIS_LEVEL: PlayerLevel = {
  sportId: "tennis",
  level: 3.4,
  surveyLevel: 3.4,
  adjustment: 0,
  band: BAND,
  surveyedAt: "2026-12-14T10:00:00Z",
  surveyVersion: 1,
  currentSurveyVersion: 1,
};

describe("levelRows", () => {
  it("lists your sports in the seed's order with the games played, unleveled until you take a survey", () => {
    // What was set before the surveys is not a 0 to 7 level (decisions D7 and D24).
    const rows = levelRows(SPORTS, STATS, [], en.ref, en.t, "en");
    expect(rows.map((r) => [r.sport, r.level, r.filled, r.bars, r.note])).toEqual([
      ["Tennis", "Unleveled", 0, 7, "3 games played"],
      ["Football", "Unleveled", 0, 7, "1 game played"],
      ["Padel", "Unleveled", 0, 7, "1 game played"],
    ]);
    expect(rows.every((r) => !r.surveyed)).toBe(true);
  });

  it("shows a sport with nothing set as unleveled too", () => {
    const rows = levelRows(
      [{ sportId: "volleyball", levelId: null, preferredPositionId: null }],
      STATS,
      [],
      en.ref,
      en.t,
      "en",
    );
    const volleyball = rows.find((r) => r.sportId === "volleyball")!;
    expect(volleyball).toMatchObject({ level: "Unleveled", filled: 0, bars: 7, note: "No games yet" });
  });

  it("adds a sport you played but did not add", () => {
    const rows = levelRows([], STATS, [], en.ref, en.t, "en");
    expect(rows.map((r) => r.sportId)).toEqual(["tennis", "football", "padel"]);
    expect(rows[0].level).toBe("Unleveled");
  });

  it("works before the stats arrive, and in Romanian", () => {
    const rows = levelRows(SPORTS, undefined, undefined, ro.ref, ro.t, "ro");
    expect(rows.map((r) => [r.sport, r.level, r.note])).toEqual([
      ["Tenis", "Fără nivel", "Niciun meci încă"],
      ["Fotbal", "Fără nivel", "Niciun meci încă"],
      ["Padel", "Fără nivel", "Niciun meci încă"],
    ]);
  });

  describe("with a level from the survey (decision D24)", () => {
    const surveyed: MySport[] = SPORTS.map((sport) =>
      sport.sportId === "tennis" ? { ...sport, level: 3.4 } : sport,
    );

    it("shows the number and its band's name, on seven bars, in place of the old level", () => {
      const rows = levelRows(surveyed, STATS, [TENNIS_LEVEL], en.ref, en.t, "en");
      expect(rows[0]).toMatchObject({ level: "3.4 Intermediate", bars: 7, filled: 4, surveyed: true });
      // The sports without a survey stay unleveled.
      expect(rows[1]).toMatchObject({ level: "Unleveled", bars: 7, filled: 0, surveyed: false });
    });

    it("offers the new survey in place of the games played when the level came from an older one", () => {
      const older = { ...TENNIS_LEVEL, surveyVersion: 1, currentSurveyVersion: 2 };
      expect(levelRows(surveyed, STATS, [older], en.ref, en.t, "en")[0].note).toBe("Take the new survey");
      expect(levelRows(surveyed, STATS, [TENNIS_LEVEL], en.ref, en.t, "en")[0].note).toBe("3 games played");
    });

    it("shows the number alone until the bands have loaded, or when they could not be", () => {
      expect(levelRows(surveyed, STATS, undefined, en.ref, en.t, "en")[0].level).toBe("3.4");
      expect(levelRows(surveyed, STATS, null, en.ref, en.t, "en")[0].level).toBe("3.4");
    });

    it("writes the number with a comma in Romanian", () => {
      const band = { ...BAND, name: "Intermediar" };
      const rows = levelRows(surveyed, STATS, [{ ...TENNIS_LEVEL, band }], ro.ref, ro.t, "ro");
      expect(rows[0].level).toBe("3,4 Intermediar");
    });

    it("lights one bar for a level under 1 and all seven at the top", () => {
      const at = (level: number) =>
        levelRows([{ ...SPORTS[1], level }], undefined, undefined, en.ref, en.t, "en")[0].filled;
      expect([0, 0.9, 1, 5.8, 6.3, 7].map(at)).toEqual([1, 1, 2, 6, 7, 7]);
    });
  });
});

describe("sportsToAdd", () => {
  it("leaves out the sports you added or played", () => {
    expect(sportsToAdd(SPORTS, STATS, en.ref).map((s) => s.label)).toEqual(["Volleyball", "Basketball"]);
    expect(
      sportsToAdd(
        [],
        { ...STATS, sports: [{ sportId: "padel", levelId: null, gamesPlayed: 2 }] },
        en.ref,
      ).map((s) => s.id),
    ).toEqual(["tennis", "football", "volleyball", "basketball"]);
  });
});

describe("badges", () => {
  const earned: Badge = {
    id: "first_game",
    title: "First game",
    iconPath: "M1 1",
    target: 1,
    progress: 1,
    earnedAt: "2026-11-14T19:30:00Z",
  };
  const inProgress: Badge = {
    id: "new_people_5",
    title: "5 games with new people",
    iconPath: "M1 1",
    target: 5,
    progress: 4,
    earnedAt: null,
  };

  it("shows the date of an earned badge in Cluj's time", () => {
    expect(badgeView(earned, en.t, "en")).toMatchObject({
      earned: true,
      caption: "14 Nov",
      label: "First game, earned 14 Nov",
    });
    expect(badgeView(earned, ro.t, "ro").caption).toBe("14 nov");
    // 23:30 UTC on 30 November is already 1 December in Cluj.
    expect(dayMonth("2026-11-30T23:30:00Z", "en")).toBe("1 Dec");
  });

  it("shows the progress of a badge in progress", () => {
    expect(badgeView(inProgress, en.t, "en")).toMatchObject({
      earned: false,
      caption: "4 of 5",
      percent: 80,
      label: "5 games with new people, 4 of 5",
    });
    expect(badgeView(inProgress, ro.t, "ro").caption).toBe("4 din 5");
  });

  it("counts the earned ones", () => {
    expect(badgesEarned([earned, earned, inProgress], en.t)).toBe("2 of 3 earned");
    expect(badgesEarned([earned, inProgress], ro.t)).toBe("1 din 2 câștigate");
  });
});

const game = (changes: Partial<MyGame>): MyGame => ({
  myReservePlace: null,
  signUpClosesAt: null,
  id: "1f3a5b7c-9d1e-4f2a-b4c6-8e0f2a4b6c8d",
  title: "Tennis doubles",
  sportId: "tennis",
  venue: { id: "clujana", name: "Terenuri tenis Clujana" },
  startsAt: "2026-12-11T17:00:00Z",
  status: "scheduled",
  myStatus: "accepted",
  organiserFirstName: "Mara",
  filled: 3,
  total: 4,
  waitingRequests: 0,
  ...changes,
});

describe("joinedRow", () => {
  it("shows a game you are in as Confirmed, with Leave", () => {
    expect(joinedRow(game({}), en.t, "en")).toMatchObject({
      month: "DEC",
      day: "11",
      title: "Tennis doubles at 19:00",
      sub: "Terenuri tenis Clujana",
      status: "Confirmed",
      statusTone: "green",
      action: "leave",
      actionText: "Leave",
      actionLabel: "Leave Tennis doubles at 19:00",
    });
  });

  it("says a spot kept by a repeating game is not confirmed yet, with Leave", () => {
    expect(joinedRow(game({ myStatus: "to_confirm" }), en.t, "en")).toMatchObject({
      status: "Not confirmed yet",
      statusTone: "grey",
      action: "leave",
      actionText: "Leave",
    });
    expect(joinedRow(game({ myStatus: "to_confirm" }), ro.t, "ro").status).toBe("Încă neconfirmat");
  });

  it("shows a request as waiting for the organiser, with Cancel", () => {
    expect(joinedRow(game({ myStatus: "requested" }), en.t, "en")).toMatchObject({
      status: "Waiting for Mara",
      statusTone: "grey",
      action: "cancel",
      actionLabel: "Cancel your request for Tennis doubles at 19:00",
    });
    expect(joinedRow(game({ myStatus: "requested" }), ro.t, "ro")).toMatchObject({
      month: "DEC",
      title: "Tennis doubles la 19:00",
      status: "Aștepți răspunsul lui Mara",
      actionText: "Anulează",
    });
  });
});

describe("organisedRow", () => {
  const football = game({
    title: "Football 6v6",
    venue: { id: "faget", name: "Făget Sport Arena" },
    startsAt: "2026-12-12T17:00:00Z",
    myStatus: "organiser",
    filled: 3,
    total: 12,
    waitingRequests: 2,
  });

  it("shows the requests waiting, with Manage", () => {
    expect(organisedRow(football, undefined, "2026-12-10", en.t, "en")).toMatchObject({
      organised: true,
      day: "12",
      title: "Football 6v6 at 19:00",
      sub: "Făget Sport Arena, 3 of 12 players",
      status: "2 requests waiting",
      action: "manage",
      actionLabel: "Manage Football 6v6 at 19:00",
    });
    expect(
      organisedRow({ ...football, waitingRequests: 1 }, undefined, "2026-12-10", en.t, "en").status,
    ).toBe("1 request waiting");
    expect(
      organisedRow({ ...football, waitingRequests: 0 }, undefined, "2026-12-10", en.t, "en").status,
    ).toBe("Open");
    expect(
      organisedRow({ ...football, waitingRequests: 20 }, undefined, "2026-12-10", ro.t, "ro").status,
    ).toBe("20 de cereri în așteptare");
  });

  it('shows a game with "Find one later" on its first day from today, with no time or court', () => {
    const later = { ...football, startsAt: null, venue: { id: null, name: "" } };
    expect(
      organisedRow(later, ["2026-12-15", "2026-12-08", "2026-12-13"], "2026-12-10", en.t, "en"),
    ).toMatchObject({ month: "DEC", day: "13", title: "Football 6v6", sub: "No court yet, 3 of 12 players" });
    expect(organisedRow(later, undefined, "2026-12-10", en.t, "en")).toMatchObject({ month: "", day: "" });
  });
});

describe("historyRow", () => {
  const played: HistoryGame = {
    gameId: "5d7f9b1d-3f5b-4d7f-9b1d-3f5b7d9f1b3d",
    title: "Tennis doubles",
    sportId: "tennis",
    startsAt: "2026-11-28T08:00:00Z",
    venue: { id: "clujana", name: "Terenuri tenis Clujana" },
    players: 4,
    total: 4,
    newToYou: 2,
    organisedByMe: false,
  };
  const organised: HistoryGame = {
    ...played,
    title: "Football 6v6",
    players: 12,
    total: 12,
    newToYou: 3,
    organisedByMe: true,
  };

  it("describes a game you played, as in the prototype", () => {
    expect(historyRow(played, "played", en.t, "en")).toMatchObject({
      sport: "tennis",
      date: "Sat 28 Nov",
      venue: "Terenuri tenis Clujana",
      meta: "4 players, 2 new to you",
    });
    expect(historyRow({ ...played, newToYou: 0 }, "played", en.t, "en").meta).toBe("4 players");
    expect(historyRow({ ...played, newToYou: 1 }, "played", ro.t, "ro")).toMatchObject({
      date: "Sâm 28 nov",
      meta: "4 jucători, 1 nou pentru tine",
    });
  });

  it("describes a game you organised under each tab", () => {
    expect(historyRow(organised, "played", en.t, "en").meta).toBe("Organised by you, 3 new to you");
    expect(historyRow({ ...organised, newToYou: 0 }, "played", en.t, "en").meta).toBe("Organised by you");
    expect(historyRow(organised, "organised", en.t, "en").meta).toBe("Full, 12 of 12 players");
    expect(historyRow({ ...organised, players: 9 }, "organised", en.t, "en").meta).toBe("9 of 12 players");
    expect(historyRow(organised, "organised", ro.t, "ro").meta).toBe("Complet, 12 din 12 jucători");
  });
});
