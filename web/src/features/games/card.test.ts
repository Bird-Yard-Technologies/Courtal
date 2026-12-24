import { describe, expect, it } from "vitest";

import { messagesFor } from "@/i18n/messages";
import { homeReference } from "@/lib/reference/seed";

import {
  cardContent,
  organisedCardContent,
  organisedLaterCardContent,
  plural,
  type MyGame,
  type OpenGame,
  signUpCardContent,
  withSpan,
} from "./card";

const en = { ref: homeReference("en"), t: messagesFor("en").gameCard };
const ro = { ref: homeReference("ro"), t: messagesFor("ro").gameCard };

/** The first card of screenshot 04-sportmenu: Tennis doubles at Clujana, 3 of 4, intermediate. */
function tennis(changes: Partial<OpenGame> = {}): OpenGame {
  return {
    myReservePlace: null,
    playersLevel: null,
    id: "1f3a5b7c-9d1e-4f2a-b4c6-8e0f2a4b6c8d",
    title: "Tennis doubles",
    sportId: "tennis",
    formatId: "doubles",
    venue: { id: "clujana", name: "Terenuri tenis Clujana" },
    startsAt: "2026-12-09T17:00:00Z",
    lengthMinutes: 90,
    levelId: "int",
    filled: 3,
    total: 4,
    publicPositions: [{ positionId: null, open: 1 }],
    organiserFirstName: "Mara",
    myStatus: null,
    ...changes,
  };
}

describe("cardContent", () => {
  it("shows the card from the screenshot, in Cluj's time", () => {
    const card = cardContent(tennis(), en.ref, en.t, "en");
    expect(card).toMatchObject({
      sport: "tennis",
      title: "Tennis doubles",
      venue: "Terenuri tenis Clujana",
      weekday: "Wed",
      day: "9",
      time: "19:00",
      spotsTaken: 3,
      spotsTotal: 4,
      spotsLabel: "3 of 4",
      level: "Intermediate",
      status: "join",
      statusLabel: "Join",
    });
    expect(card.label).toBe("Tennis doubles at Terenuri tenis Clujana, Wednesday 9 December, 19:00");
  });

  it("speaks Romanian", () => {
    const card = cardContent(tennis(), ro.ref, ro.t, "ro");
    expect(card.weekday).toBe("Mie");
    expect(card.spotsLabel).toBe("3 din 4");
    expect(card.statusLabel).toBe("Intră");
  });

  it("dates a game just after midnight in Cluj by Cluj's day", () => {
    const card = cardContent(tennis({ startsAt: "2026-12-09T22:30:00Z" }), en.ref, en.t, "en");
    expect(card.day).toBe("10");
    expect(card.weekday).toBe("Thu");
    expect(card.time).toBe("00:30");
  });

  it("tags a game I asked for or joined", () => {
    expect(cardContent(tennis({ myStatus: "requested" }), en.ref, en.t, "en")).toMatchObject({
      status: "pending",
      statusLabel: "Pending",
    });
    expect(cardContent(tennis({ myStatus: "accepted" }), en.ref, en.t, "en")).toMatchObject({
      status: "in",
      statusLabel: "You're in",
    });
  });

  it("asks me to confirm a spot a repeating game kept from last time", () => {
    expect(cardContent(tennis({ myStatus: "to_confirm" }), en.ref, en.t, "en")).toMatchObject({
      status: "confirm",
      statusLabel: "Confirm",
    });
    expect(cardContent(tennis({ myStatus: "to_confirm" }), ro.ref, ro.t, "ro").statusLabel).toBe("Confirmă");
  });
});

/** A game you organise: Football 6v6 at Făget on Saturday 12 December at 19:00, 3 of 12. */
function organised(changes: Partial<MyGame> = {}): MyGame & { startsAt: string } {
  return {
    id: "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a",
    title: "Football 6v6",
    sportId: "football",
    venue: { id: "faget", name: "Făget Sport Arena" },
    startsAt: "2026-12-12T17:00:00Z",
    status: "scheduled",
    myStatus: "organiser",
    organiserFirstName: "Andrei",
    filled: 3,
    total: 12,
    waitingRequests: 0,
    ...changes,
  } as MyGame & { startsAt: string };
}

describe("organisedCardContent", () => {
  it("tags your game with the requests waiting", () => {
    const card = organisedCardContent(organised({ waitingRequests: 2 }), "int", en.ref, en.t, "en", {
      yourGame: true,
    });
    expect(card).toMatchObject({
      status: "organiser",
      statusLabel: "2 requests",
      weekday: "Sat",
      day: "12",
      time: "19:00",
      spotsLabel: "3 of 12",
      level: "Intermediate",
    });
    expect(
      organisedCardContent(organised({ waitingRequests: 1 }), "int", ro.ref, ro.t, "ro", { yourGame: true })
        .statusLabel,
    ).toBe("1 cerere");
  });

  it("says Your game without requests in the calendar, and nothing in the list", () => {
    expect(organisedCardContent(organised(), "int", en.ref, en.t, "en", { yourGame: true }).statusLabel).toBe(
      "Your game",
    );
    expect(
      organisedCardContent(organised(), "int", en.ref, en.t, "en", { yourGame: false }).statusLabel,
    ).toBeUndefined();
  });

  it("says Every Sat on a repeating game, in the calendar and in the list, unless requests wait", () => {
    const every = (yourGame: boolean, changes: Partial<MyGame> = {}) =>
      organisedCardContent(organised(changes), "int", en.ref, en.t, "en", { yourGame, repeats: true })
        .statusLabel;
    expect(every(true)).toBe("Every Sat");
    expect(every(false)).toBe("Every Sat");
    expect(every(true, { waitingRequests: 2 })).toBe("2 requests");
    expect(
      organisedCardContent(organised(), "int", ro.ref, ro.t, "ro", { yourGame: true, repeats: true })
        .statusLabel,
    ).toBe("În fiecare sâm");
  });
});

describe("plural", () => {
  const forms = { one: "1 meci", other: "{n} meciuri", many: "{n} de meciuri" };

  it("uses the Romanian form for 20 and more", () => {
    expect(plural(1, forms, "ro")).toBe("1 meci");
    expect(plural(3, forms, "ro")).toBe("3 meciuri");
    expect(plural(19, forms, "ro")).toBe("19 meciuri");
    expect(plural(20, forms, "ro")).toBe("20 de meciuri");
    expect(plural(101, forms, "ro")).toBe("101 meciuri");
    expect(plural(120, forms, "ro")).toBe("120 de meciuri");
  });

  it("has two forms in English", () => {
    const enForms = { one: "1 game", other: "{n} games", many: "{n} games" };
    expect(plural(1, enForms, "en")).toBe("1 game");
    expect(plural(20, enForms, "en")).toBe("20 games");
  });
});

describe("a game of a group on a card", () => {
  it("shows a sign-up or a reserve place as pending, and a declined week as join, until COURTAL-162", () => {
    const status = (myStatus: OpenGame["myStatus"]) =>
      cardContent(tennis({ myStatus }), en.ref, en.t, "en").status;
    expect(status("signed_up")).toBe("pending");
    expect(status("reserve")).toBe("pending");
    expect(status("declined_week")).toBe("join");
  });
});

describe("a game you organise without a time", () => {
  const game = {
    id: "g",
    title: "Volleyball 6v6",
    sportId: "volleyball",
    venue: { id: null, name: "" },
    startsAt: null,
    status: "scheduled",
    myStatus: "organiser",
    organiserFirstName: "Iarina",
    filled: 2,
    total: 12,
    waitingRequests: 0,
    myReservePlace: null,
    playersLevel: null,
    signUpClosesAt: null,
  } as const;

  it("shows the week over its first day from today, no time and no court yet", () => {
    const card = organisedLaterCardContent(
      game,
      { levelId: "beg", candidateDays: ["2026-12-15", "2026-12-08", "2026-12-13"] },
      "2026-12-10",
      en.ref,
      en.t,
      "en",
    );
    expect(card).toMatchObject({
      label: "Volleyball 6v6, no court yet, players pick a time",
      venue: "No court yet",
      weekday: "Week",
      day: "13",
      time: "",
      level: "Beginner",
      status: "organiser",
      statusLabel: undefined,
    });
  });

  it("is tagged with its requests, in Romanian too", () => {
    const card = organisedLaterCardContent(
      { ...game, waitingRequests: 3 },
      {},
      "2026-12-10",
      ro.ref,
      ro.t,
      "ro",
    );
    expect(card).toMatchObject({
      weekday: "Săpt",
      day: "",
      venue: "Încă fără teren",
      statusLabel: "3 cereri",
    });
  });
});

describe("a game of your group waiting for your answer (COURTAL-162)", () => {
  it("says until when you can sign up, in Cluj's time", () => {
    const game = {
      id: "g",
      title: "Volleyball 6v6",
      sportId: "volleyball",
      venue: { id: "unirea", name: "Baza Sportivă Unirea" },
      startsAt: "2026-12-17T18:00:00Z",
      status: "scheduled",
      myStatus: null,
      organiserFirstName: "Mircea",
      filled: 4,
      total: 12,
      waitingRequests: 0,
      myReservePlace: null,
      signUpClosesAt: "2026-12-16T18:00:00Z",
    } as const;
    const card = signUpCardContent(game, en.ref, en.t, "en");
    expect(card).toMatchObject({ status: "confirm", statusLabel: "Sign up by Wed 20:00" });
  });
});

describe("the span of the players' levels (COURTAL-194)", () => {
  it("follows the game's level, with commas", () => {
    expect(withSpan("Intermediate", { min: 2.8, max: 3.4 }, en.t, "en")).toBe(
      "Intermediate, players 2.8 to 3.4",
    );
    expect(withSpan("Intermediate", { min: 3, max: 3 }, en.t, "en")).toBe("Intermediate, players 3.0");
    expect(withSpan("Mediu", { min: 2.8, max: 3.4 }, ro.t, "ro")).toBe("Mediu, jucători între 2,8 și 3,4");
  });

  it("is left out when nobody in the game has a level", () => {
    expect(withSpan("Intermediate", null, en.t, "en")).toBe("Intermediate");
  });

  it("stands alone, capitalised, for a game with no level", () => {
    expect(withSpan("", { min: 2.8, max: 3.4 }, en.t, "en")).toBe("Players 2.8 to 3.4");
  });
});
