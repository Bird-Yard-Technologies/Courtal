// @vitest-environment node
import { describe, expect, it } from "vitest";

import { messagesFor } from "@/i18n/messages";
import { inviteReference } from "@/lib/reference/seed";

import { footballInvite, laterInvite } from "./fixtures";
import {
  calendarUrl,
  cleanPick,
  inviteAddress,
  inviteState,
  isPast,
  joinBody,
  joinedLine,
  joinLabel,
  mapsUrl,
  NO_PICK,
  pickFrom,
  spotRows,
  spotsLeft,
  timeTiles,
  validCode,
  waitPosition,
  venueLine,
  whenLine,
} from "./invite";

const en = messagesFor("en");
const ro = messagesFor("ro");
const ref = inviteReference("en");
const refRo = inviteReference("ro");

describe("an invite code", () => {
  it("is 4 to 8 letters and digits, as the API takes it", () => {
    expect(validCode("7KQ2")).toBe(true);
    expect(validCode("7axwwk")).toBe(true);
    expect(validCode("abc")).toBe(false);
    expect(validCode("ABCDEFGHJ")).toBe(false);
    expect(validCode("7KQ2/..")).toBe(false);
    expect(validCode("")).toBe(false);
  });
});

describe("the spots left", () => {
  it("adds up every position, and says nothing when the game is full", () => {
    const open = (...n: number[]) =>
      footballInvite({ openPositions: n.map((open, i) => ({ positionId: ["gk", "def"][i], open })) });
    expect(spotsLeft(open(1, 2), en.invite, "en")).toBe("3 spots left");
    expect(spotsLeft(open(0, 1), en.invite, "en")).toBe("1 spot left");
    expect(spotsLeft(open(0, 0), en.invite, "en")).toBeNull();
    expect(spotsLeft(open(20), ro.invite, "ro")).toBe("20 de locuri libere");
  });
});

describe("the state of the page", () => {
  const before = new Date("2026-12-12T16:59:00Z");
  const after = new Date("2026-12-12T17:00:00Z");

  it("is open while the game has a free spot and has not started", () => {
    expect(inviteState(footballInvite(), before)).toBe("open");
  });

  it("is cancelled or past from the game's own status, whatever the clock says", () => {
    expect(inviteState(footballInvite({ status: "cancelled" }), before)).toBe("cancelled");
    expect(inviteState(footballInvite({ status: "finished" }), before)).toBe("past");
    expect(inviteState(footballInvite({ status: "finished" }))).toBe("past");
  });

  it("says that the game has started, as the API refuses to join from then on", () => {
    expect(isPast(footballInvite(), before)).toBe(false);
    expect(inviteState(footballInvite(), after)).toBe("started");
  });

  it("leaves the clock out on the server", () => {
    expect(inviteState(footballInvite({ startsAt: "2020-01-01T10:00:00Z" }))).toBe("open");
  });

  it("is past for a Find one later game once every day has gone by in Bucharest", () => {
    // 13 December, 23:30 in Bucharest: the last day is still today.
    expect(inviteState(laterInvite(), new Date("2026-12-13T21:30:00Z"))).toBe("open");
    // 14 December, 00:30 in Bucharest.
    expect(inviteState(laterInvite(), new Date("2026-12-13T22:30:00Z"))).toBe("past");
  });

  it("is full when no position has a free spot", () => {
    const full = footballInvite({
      openPositions: [
        { positionId: "gk", open: 0 },
        { positionId: "def", open: 0 },
      ],
    });
    expect(inviteState(full, before)).toBe("full");
    expect(inviteState(laterInvite({ openPositions: [{ positionId: null, open: 0 }] }), before)).toBe("full");
  });

  it("says cancelled before full, and started before full", () => {
    const full = { openPositions: [{ positionId: "gk", open: 0 }] };
    expect(inviteState(footballInvite({ ...full, status: "cancelled" }), before)).toBe("cancelled");
    expect(inviteState(footballInvite(full), after)).toBe("started");
  });
});

describe("the lines on the card", () => {
  it("gives the date and the hours in Bucharest, as the screenshot does", () => {
    expect(whenLine(footballInvite(), ref, en.share, "en")).toBe("Saturday 12 Dec, 19:00-20:30");
    expect(whenLine(footballInvite(), refRo, ro.share, "ro")).toBe("Sâmbătă 12 dec, 19:00-20:30");
  });

  it("never says Today: the link is opened days after it was sent", () => {
    const line = whenLine(footballInvite({ startsAt: new Date().toISOString() }), ref, en.share, "en");
    expect(line).not.toContain("Today");
  });

  it("ends a late game after midnight", () => {
    expect(whenLine(footballInvite({ startsAt: "2026-12-12T21:00:00Z" }), ref, en.share, "en")).toBe(
      "Saturday 12 Dec, 23:00-00:30",
    );
  });

  it("lists the days and times of day of a Find one later game, days in order", () => {
    expect(whenLine(laterInvite(), ref, en.share, "en")).toBe("Sat and Sun, evening or morning");
    expect(whenLine(laterInvite(), refRo, ro.share, "ro")).toBe("Sâm și dum, seara sau dimineața");
  });

  it("names the venue and the level, or says there is no court yet", () => {
    expect(venueLine(footballInvite(), ref, en.share)).toBe("Făget Sport Arena, Intermediate");
    expect(venueLine(laterInvite(), ref, en.share)).toBe("No court yet, Intermediate");
    expect(venueLine(footballInvite(), refRo, ro.share)).toBe("Făget Sport Arena, Mediu");
  });
});

describe("Pick your spot", () => {
  it("has a row per position, with how many are open", () => {
    expect(spotRows(footballInvite(), ref, en.invite, "en")).toEqual([
      { positionId: "gk", label: "Goalkeeper", detail: "1 open", full: false },
      { positionId: "def", label: "Defender", detail: "3 open", full: false },
      { positionId: "mid", label: "Midfielder", detail: "2 open", full: false },
      { positionId: "fwd", label: "Forward", detail: "3 open", full: false },
    ]);
  });

  it("marks a position with no spot left as Full", () => {
    const invite = footballInvite({
      openPositions: [
        { positionId: "gk", open: 0 },
        { positionId: "def", open: 3 },
      ],
    });
    expect(spotRows(invite, refRo, ro.invite, "ro")).toEqual([
      { positionId: "gk", label: "Portar", detail: "Complet", full: true },
      { positionId: "def", label: "Fundaș", detail: "3 libere", full: false },
    ]);
  });

  it("has no rows when there is nothing to choose", () => {
    expect(spotRows(laterInvite(), ref, en.invite, "en")).toEqual([]);
    const oneKind = footballInvite({ openPositions: [{ positionId: "player", open: 3 }] });
    expect(spotRows(oneKind, ref, en.invite, "en")).toEqual([]);
  });
});

describe("When can you play?", () => {
  it("has a tile per day and time of day the organiser offered, days in order", () => {
    expect(timeTiles(laterInvite(), ref)).toEqual([
      { id: "2026-12-12.evening", title: "Sat 12", detail: "Evening, 19-23" },
      { id: "2026-12-12.morning", title: "Sat 12", detail: "Morning, 08-12" },
      { id: "2026-12-13.evening", title: "Sun 13", detail: "Evening, 19-23" },
      { id: "2026-12-13.morning", title: "Sun 13", detail: "Morning, 08-12" },
    ]);
    expect(timeTiles(laterInvite(), refRo)[0]).toEqual({
      id: "2026-12-12.evening",
      title: "Sâm 12",
      detail: "Seara, 19-23",
    });
  });

  it("has no tiles for a game with a court and a time", () => {
    expect(timeTiles(footballInvite(), ref)).toEqual([]);
  });
});

describe("what Join sends", () => {
  it("waits for a position when the game has several", () => {
    expect(joinBody(footballInvite(), NO_PICK)).toBeNull();
    expect(joinBody(footballInvite(), { positionId: "def", times: [] })).toEqual({ positionId: "def" });
  });

  it("refuses a position that is full or that the game does not have", () => {
    const invite = footballInvite({
      openPositions: [
        { positionId: "gk", open: 0 },
        { positionId: "def", open: 3 },
      ],
    });
    expect(joinBody(invite, { positionId: "gk", times: [] })).toBeNull();
    expect(joinBody(invite, { positionId: "setter", times: [] })).toBeNull();
  });

  it("sends the game's only kind of spot without asking", () => {
    const oneKind = footballInvite({ openPositions: [{ positionId: "player", open: 3 }] });
    expect(joinBody(oneKind, NO_PICK)).toEqual({ positionId: "player" });
  });

  it("sends no position when positions are off", () => {
    const off = footballInvite({ positionsEnabled: false, openPositions: [{ positionId: null, open: 9 }] });
    expect(joinBody(off, { positionId: "def", times: [] })).toEqual({ positionId: null });
  });

  it("sends exactly the chosen tiles, for a Find one later game (COURTAL-394)", () => {
    expect(joinBody(laterInvite(), NO_PICK)).toBeNull();
    expect(
      joinBody(laterInvite(), { positionId: null, times: ["2026-12-13.morning", "2026-12-12.evening"] }),
    ).toEqual({
      positionId: null,
      availableTimes: [
        { day: "2026-12-12", timeWindowId: "evening" },
        { day: "2026-12-13", timeWindowId: "morning" },
      ],
    });
  });

  it("ignores a tile the game does not offer", () => {
    expect(joinBody(laterInvite(), { positionId: null, times: ["2026-12-20.evening"] })).toBeNull();
  });
});

describe("the choice in the page's address", () => {
  it("survives the trip to Welcome and back", () => {
    const pick = { positionId: "def", times: [] };
    expect(inviteAddress("/g/7KQ2", pick)).toBe("/g/7KQ2?spot=def");
    expect(pickFrom({ spot: "def" })).toEqual(pick);

    const later = { positionId: null, times: ["2026-12-12.evening", "2026-12-13.morning"] };
    const address = inviteAddress("/ro/g/7KQ2", later);
    expect(address).toBe("/ro/g/7KQ2?times=2026-12-12.evening%2C2026-12-13.morning");
    const params = Object.fromEntries(new URL(address, "https://courtal.invalid").searchParams);
    expect(pickFrom(params)).toEqual(later);
  });

  it("is the plain address when nothing is chosen", () => {
    expect(inviteAddress("/g/7KQ2", NO_PICK)).toBe("/g/7KQ2");
    expect(pickFrom({})).toEqual(NO_PICK);
  });

  it("drops anything that is not a position or a tile", () => {
    expect(pickFrom({ spot: "<script>", times: "tomorrow,2026-12-12.evening,../x" })).toEqual({
      positionId: null,
      times: ["2026-12-12.evening"],
    });
    expect(pickFrom({ spot: ["def", "gk"] })).toEqual({ positionId: "def", times: [] });
  });

  it("forgets a position that filled up meanwhile", () => {
    const invite = footballInvite({
      openPositions: [
        { positionId: "gk", open: 0 },
        { positionId: "def", open: 3 },
      ],
    });
    expect(cleanPick(invite, { positionId: "gk", times: ["2026-12-12.evening"] })).toEqual(NO_PICK);
    expect(cleanPick(invite, { positionId: "def", times: [] })).toEqual({ positionId: "def", times: [] });
    expect(cleanPick(laterInvite(), { positionId: null, times: ["2026-12-12.evening", "x"] })).toEqual({
      positionId: null,
      times: ["2026-12-12.evening"],
    });
  });
});

describe("waiting for a spot (COURTAL-424)", () => {
  const spots = (gk: number, def: number) => [
    { positionId: "gk", open: gk },
    { positionId: "def", open: def },
  ];
  const gk = { positionId: "gk", times: [] };

  it("keeps a full position picked where it can be waited for", () => {
    expect(cleanPick(footballInvite({ openPositions: spots(0, 3), waitingList: true }), gk)).toEqual(gk);
  });

  it("waits for the full position you picked, and joins a free one", () => {
    const invite = footballInvite({ openPositions: spots(0, 3), waitingList: true });
    expect(waitPosition(invite, gk)).toBe("gk");
    expect(waitPosition(invite, { positionId: "def", times: [] })).toBeUndefined();
    expect(waitPosition(invite, NO_PICK)).toBeUndefined();
  });

  it("asks for a position in a full game with positions, and for nothing without them", () => {
    const full = footballInvite({ openPositions: spots(0, 0), waitingList: true });
    expect(waitPosition(full, NO_PICK)).toBeUndefined();
    expect(waitPosition(full, gk)).toBe("gk");
    const singles = { positionsEnabled: false, waitingList: true };
    expect(
      waitPosition(footballInvite({ ...singles, openPositions: [{ positionId: null, open: 0 }] }), NO_PICK),
    ).toBeNull();
    expect(
      waitPosition(footballInvite({ ...singles, openPositions: [{ positionId: null, open: 1 }] }), NO_PICK),
    ).toBeUndefined();
  });

  it("waits for nothing where the game has no waiting list", () => {
    expect(waitPosition(footballInvite({ openPositions: spots(0, 0) }), gk)).toBeUndefined();
  });
});

describe("joining and after", () => {
  it("asks to join when the organiser accepts each person", () => {
    expect(joinLabel(footballInvite(), en.invite)).toBe("Join game");
    expect(joinLabel(footballInvite({ linkJoin: "approval" }), en.invite)).toBe("Ask to join");
  });

  it("repeats the date under You're in, or says who confirms", () => {
    const texts = { invite: en.invite, share: en.share };
    expect(joinedLine(footballInvite(), "accepted", ref, texts, "en")).toBe("Saturday 12 Dec, 19:00-20:30");
    expect(joinedLine(laterInvite(), "accepted", ref, texts, "en")).toBe("Andrei will confirm the time.");
    expect(joinedLine(footballInvite(), "requested", ref, texts, "en")).toBe(
      "Waiting for Andrei to accept you",
    );
    // It filled up while they waited (COURTAL-384).
    expect(joinedLine(footballInvite({ openPositions: [] }), "requested", ref, texts, "en")).toBe(
      "The game is full. Andrei can accept you if a spot opens.",
    );
  });

  it("links the venue in Google Maps and the game's calendar file", () => {
    expect(mapsUrl("Făget Sport Arena", "Cluj-Napoca")).toBe(
      "https://www.google.com/maps/search/?api=1&query=F%C4%83get%20Sport%20Arena%2C%20Cluj-Napoca",
    );
    expect(calendarUrl("7KQ2")).toBe("/api/v1/public/invites/7KQ2/calendar.ics");
  });
});
