import { describe, expect, it } from "vitest";

import { messagesFor } from "@/i18n/messages";

import type { GameDetail, PlayerSummary } from "./detail";
import {
  doneText,
  isMine,
  memberProblem,
  organiserInfo,
  organiserPlayerRows,
  personOf,
  bandName,
  requestRows,
  visibilityLabel,
  type JoinRequest,
} from "./organiser";
import { gameSheetReference } from "./reference";

const en = { ref: gameSheetReference("en"), t: messagesFor("en").gameSheet };
const ro = { ref: gameSheetReference("ro"), t: messagesFor("ro").gameSheet };

const TODAY = "2026-12-10";

const player = (changes: Partial<PlayerSummary>): PlayerSummary => ({
  leftLate: false,
  preferredPositionId: null,
  level: 3.9,
  membershipId: "11111111-1111-4111-8111-111111111111",
  userId: "5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4",
  firstName: "Vlad",
  initial: "V",
  avatarUrl: null,
  levelId: "int",
  gamesPlayed: 27,
  positionId: "def",
  organiser: false,
  guest: false,
  ...changes,
});

const ME = player({
  membershipId: "00000000-0000-4000-8000-000000000000",
  userId: "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63",
  firstName: "Iarina",
  initial: "I",
  positionId: "gk",
  organiser: true,
});

const request = (changes: Partial<JoinRequest> = {}): JoinRequest => ({
  membershipId: "22222222-2222-4222-8222-222222222222",
  player: player({
    membershipId: null,
    userId: "aaaa1111-1111-4111-8111-111111111111",
    firstName: "Andrei",
    initial: "A",
  }),
  positionId: "gk",
  requestedAt: "2026-12-10T09:00:00Z",
  source: "public_list",
  ...changes,
});

/** Screenshot 16-organiser: your Football 6v6 on Saturday 12 December at 19:00, 3 of 12 players. */
function mine(changes: Partial<GameDetail> = {}): GameDetail {
  return {
    groupId: null,
    signUp: null,
    mySpotOffers: [],
    myAttendance: null,
    myReservePlace: null,
    lateCancelHours: null,
    myLeftLate: false,
    id: "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a",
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
    startsAt: "2026-12-12T17:00:00Z",
    endsAt: "2026-12-12T18:30:00Z",
    lengthMinutes: 90,
    spotsOpen: 9,
    openPositions: [],
    organiser: ME,
    players: [
      ME,
      player({}),
      player({
        membershipId: "33333333-3333-4333-8333-333333333333",
        userId: null,
        firstName: "Mara",
        initial: "M",
        positionId: "fwd",
        levelId: null,
        guest: true,
      }),
    ],
    myStatus: "organiser",
    openToEveryone: false,
    requests: [
      request(),
      request({
        membershipId: "44444444-4444-4444-8444-444444444444",
        player: player({
          membershipId: null,
          userId: "bbbb1111-1111-4111-8111-111111111111",
          firstName: "Sorin",
          initial: "S",
          level: null,
          levelId: "beg",
        }),
        positionId: "def",
        source: "invite_link",
      }),
    ],
    ...changes,
  };
}

describe("the organiser sheet", () => {
  it("is the sheet of a game you organise, and of no other", () => {
    expect(isMine(mine())).toBe(true);
    expect(isMine(mine({ myStatus: "accepted" }))).toBe(false);
    expect(isMine(mine({ myStatus: null }))).toBe(false);
  });

  it("does not count who left late: their place is free again (COURTAL-419)", () => {
    const game = mine({ players: [ME, player({ leftLate: true })], spotsOpen: 1 });
    expect(organiserInfo(game, en.ref, en.t, "en", TODAY).at(-1)?.value).toBe("1 of 2");
  });

  it("shows When, Format, Level and Players as in the screenshot", () => {
    expect(organiserInfo(mine(), en.ref, en.t, "en", TODAY)).toEqual([
      { key: "when", label: "When", value: "Sat 12 Dec, 19:00-20:30" },
      { key: "format", label: "Format", value: "Football 6v6" },
      { key: "level", label: "Level", value: "Intermediate" },
      { key: "players", label: "Players", value: "3 of 12" },
    ]);
  });

  it("says Today and Tomorrow, and that players pick a time when there is none", () => {
    const when = (game: GameDetail) => organiserInfo(game, en.ref, en.t, "en", TODAY)[0].value;
    expect(when(mine({ startsAt: "2026-12-10T17:00:00Z", endsAt: "2026-12-10T18:00:00Z" }))).toBe(
      "Today, 19:00-20:00",
    );
    expect(when(mine({ startsAt: "2026-12-11T17:00:00Z", endsAt: "2026-12-11T19:00:00Z" }))).toBe(
      "Tomorrow, 19:00-21:00",
    );
    expect(when(mine({ startsAt: null, endsAt: null }))).toBe("Players pick a time");
  });

  it("writes When of a repeating game as every Saturday", () => {
    const when = (repeat: "weekly" | "biweekly" | null, game = mine()) =>
      organiserInfo(game, en.ref, en.t, "en", TODAY, repeat)[0].value;
    expect(when("weekly")).toBe("Every Saturday, 19:00-20:30");
    expect(when("biweekly")).toBe("Every other Saturday, 19:00-20:30");
    expect(when(null)).toBe("Sat 12 Dec, 19:00-20:30");
    expect(when("weekly", mine({ startsAt: null, endsAt: null }))).toBe("Players pick a time");
    expect(organiserInfo(mine(), ro.ref, ro.t, "ro", TODAY, "weekly")[0].value).toBe(
      "În fiecare sâmbătă, 19:00-20:30",
    );
  });

  it("writes the info in Romanian", () => {
    const info = organiserInfo(mine(), ro.ref, ro.t, "ro", TODAY);
    expect(info.map((box) => box.label)).toEqual(["Când", "Format", "Nivel", "Jucători"]);
    expect(info[3].value).toBe("3 din 12");
  });

  it("labels the game Private, or Open to everyone", () => {
    expect(visibilityLabel(mine(), en.t)).toBe("Private");
    expect(visibilityLabel(mine({ openToEveryone: true }), en.t)).toBe("Open to everyone");
    expect(visibilityLabel(mine({ openToEveryone: true, startsAt: null }), en.t)).toBe(
      "Open to everyone once it has a time",
    );
    expect(visibilityLabel(mine({ openToEveryone: null }), en.t)).toBe("Private");
    expect(visibilityLabel(mine({ openToEveryone: true }), ro.t)).toBe("Deschis tuturor");
  });
});

describe("Want to join", () => {
  it("has the requester's photo, which the organiser may see (D29, Q3)", () => {
    const game = mine();
    const photo = "/api/v1/players/aaaa1111-1111-4111-8111-111111111111/photo?v=1";
    game.requests![0].player.avatarUrl = photo;
    expect(requestRows(game, en.ref, en.t, "en").map((row) => row.photo)).toEqual([photo, null]);
  });

  it("lists each request with the position and the level, as the prototype writes them", () => {
    expect(requestRows(mine(), en.ref, en.t, "en")).toEqual([
      {
        membershipId: "22222222-2222-4222-8222-222222222222",
        userId: "aaaa1111-1111-4111-8111-111111111111",
        name: "Andrei",
        initial: "A",
        photo: null,
        sub: "Goalkeeper, level 3.9",
        lines: ["Intermediate, from the survey", "27 games played"],
        canAccept: true,
      },
      {
        membershipId: "44444444-4444-4444-8444-444444444444",
        userId: "bbbb1111-1111-4111-8111-111111111111",
        name: "Sorin",
        initial: "S",
        photo: null,
        // No level from the survey: unleveled, whatever they set before it (decisions D7 and D24).
        sub: "Defender, unleveled",
        lines: ["27 games played"],
        canAccept: true,
      },
    ]);
  });

  it("names the band, the games played and the preferred position (COURTAL-194)", () => {
    const game = mine({
      requests: [
        request({ player: { ...request().player, level: 2.4, gamesPlayed: 1, preferredPositionId: "gk" } }),
      ],
    });
    expect(requestRows(game, en.ref, en.t, "en")[0].lines).toEqual([
      "Improver, from the survey",
      "1 game played",
      "Usually plays goalkeeper",
    ]);
    const none = mine({ requests: [request({ player: { ...request().player, gamesPlayed: 0 } })] });
    expect(requestRows(none, en.ref, en.t, "en")[0].lines).toContain("No games played yet");
    expect(requestRows(game, ro.ref, ro.t, "ro")[0].lines[0]).toBe("În progres, din chestionar");
  });

  it("adds the organiser's own level in a game for two", () => {
    const game = mine({ players: [ME], spotsOpen: 1, requests: [request()] });
    expect(requestRows(game, en.ref, en.t, "en")[0].lines.at(-1)).toMatch(/^You: (level [\d.]+|unleveled)$/);
  });

  it("names every band from the survey's table", () => {
    expect([0, 0.9, 1, 2.95, 3, 4.5, 5, 6, 7].map((level) => bandName(level, en.t))).toEqual([
      "New to the sport",
      "New to the sport",
      "Beginner",
      "Improver",
      "Intermediate",
      "Advanced",
      "Expert",
      "Elite",
      "Elite",
    ]);
  });

  it("offers no Accept when the position is full", () => {
    const [row] = requestRows(mine({ requests: [request({ positionFull: true })] }), en.ref, en.t, "en");
    expect(row).toMatchObject({ sub: "No spot left", canAccept: false });
  });

  it("says Player in a game without positions", () => {
    const game = mine({
      positionsEnabled: false,
      requests: [
        request({ positionId: null }),
        request({ positionId: null, player: player({ firstName: "Ana", level: null, levelId: null }) }),
      ],
    });
    expect(requestRows(game, en.ref, en.t, "en").map((row) => row.sub)).toEqual([
      "Player, level 3.9",
      "Player, unleveled",
    ]);
  });

  it("is empty for a game with no requests, or one that sends none", () => {
    expect(requestRows(mine({ requests: [] }), en.ref, en.t, "en")).toEqual([]);
    expect(requestRows(mine({ requests: null }), en.ref, en.t, "en")).toEqual([]);
  });

  it("writes the rows in Romanian", () => {
    expect(requestRows(mine(), ro.ref, ro.t, "ro").map((row) => row.sub)).toEqual([
      "Portar, nivel 3,9",
      "Fundaș, fără nivel",
    ]);
  });
});

describe("Players", () => {
  it("lists you as the organiser, who cannot be removed, then the others with Remove", () => {
    const rows = organiserPlayerRows(mine(), en.ref, en.t);
    expect(rows.map((row) => [row.name, row.sub, row.tone, row.canRemove, row.opens])).toEqual([
      ["You, organiser", "Goalkeeper", "organiser", false, "you"],
      ["Vlad", "Defender", "player", true, "player"],
      ["Mara", "Forward", "player", true, "none"],
    ]);
    expect(rows[1].firstName).toBe("Vlad");
  });

  it("marks the players a repeating game carried over who have not confirmed yet", () => {
    const toConfirm = new Set(["5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4"]);
    expect(organiserPlayerRows(mine(), en.ref, en.t, toConfirm).map((row) => row.sub)).toEqual([
      "Goalkeeper",
      "Defender, not confirmed yet",
      "Forward",
    ]);
    expect(organiserPlayerRows(mine(), ro.ref, ro.t, toConfirm)[1].sub).toBe("Fundaș, încă neconfirmat");
  });

  it("marks a player who left late, for the organiser, with no Remove (COURTAL-192)", () => {
    const game = mine({ players: [ME, player({ leftLate: true })] });
    const row = organiserPlayerRows(game, en.ref, en.t)[1];
    expect([row.sub, row.canRemove]).toEqual(["Left late", false]);
    expect(organiserPlayerRows(game, ro.ref, ro.t)[1].sub).toBe("A plecat târziu");
  });

  it("offers no Remove without the id the API removes by", () => {
    const game = mine({ players: [ME, player({ membershipId: null })] });
    expect(organiserPlayerRows(game, en.ref, en.t)[1].canRemove).toBe(false);
  });

  it("says Player in a game without positions", () => {
    const game = mine({ positionsEnabled: false, players: [ME, player({ positionId: null })] });
    expect(organiserPlayerRows(game, en.ref, en.t).map((row) => row.sub)).toEqual(["Player", "Player"]);
    expect(organiserPlayerRows(game, ro.ref, ro.t)[0]).toMatchObject({
      name: "Tu, organizator",
      sub: "Jucător",
    });
  });

  it("finds a player or a requester by their id, for the profile sheet", () => {
    const game = mine();
    expect(personOf(game, "5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4")?.firstName).toBe("Vlad");
    expect(personOf(game, "bbbb1111-1111-4111-8111-111111111111")?.firstName).toBe("Sorin");
    expect(personOf(game, "nobody")).toBeUndefined();
  });
});

describe("what the organiser is told", () => {
  it("uses the prototype's toasts for accept, decline and remove", () => {
    expect(doneText("accept", "Andrei", en.t)).toBe("Andrei is in");
    expect(doneText("decline", "Andrei", en.t)).toBe("Andrei gets a message");
    expect(doneText("remove", "Vlad", en.t)).toBe("Vlad removed");
    expect(doneText("accept", "Andrei", ro.t)).toBe("Andrei e în joc");
  });

  it("says why an accept failed, and nothing when the person is already where they should be", () => {
    const type = (name: string) => `https://courtal.app/problems/${name}`;
    expect(memberProblem(type("position-full"), "Andrei", en.t)).toBe("There is no spot left for Andrei.");
    expect(memberProblem(type("game-full"), "Andrei", en.t)).toBe("There is no spot left for Andrei.");
    expect(memberProblem(type("game-cancelled"), "Andrei", en.t)).toBe("This game was cancelled.");
    expect(memberProblem(type("game-past"), "Andrei", en.t)).toBe("This game has already happened.");
    for (const quiet of ["member-not-found", "not-a-request", "not-a-player", "already-joined"]) {
      expect(memberProblem(type(quiet), "Andrei", en.t)).toBeNull();
    }
    expect(memberProblem(undefined, "Andrei", en.t)).toBe("That did not work. Try again.");
    expect(memberProblem(type("something-new"), "Andrei", en.t)).toBe("That did not work. Try again.");
  });
});
