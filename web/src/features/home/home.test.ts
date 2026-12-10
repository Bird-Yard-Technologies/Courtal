import { describe, expect, it } from "vitest";

import { messagesFor } from "@/i18n/messages";
import { homeReference } from "@/lib/reference/seed";

import { cardContent, greeting, partOfDay, type OpenGame } from "./home";

const en = { ref: homeReference("en"), t: messagesFor("en").home };
const ro = { ref: homeReference("ro"), t: messagesFor("ro").home };

/** The first card of screenshot 04-sportmenu: Tennis doubles at Clujana, 3 of 4, intermediate. */
function tennis(changes: Partial<OpenGame> = {}): OpenGame {
  return {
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

describe("greeting", () => {
  it("turns at 12:00 and 18:00, as in the prototype", () => {
    expect(partOfDay(0)).toBe("morning");
    expect(partOfDay(11)).toBe("morning");
    expect(partOfDay(12)).toBe("afternoon");
    expect(partOfDay(17)).toBe("afternoon");
    expect(partOfDay(18)).toBe("evening");
    expect(partOfDay(23)).toBe("evening");
  });

  it("greets by first name in both languages", () => {
    expect(greeting(15, "Iarina", en.t)).toBe("Good afternoon, Iarina");
    expect(greeting(8, "Iarina", ro.t)).toBe("Bună dimineața, Iarina");
    expect(greeting(20, "Iarina", ro.t)).toBe("Bună seara, Iarina");
  });

  it("leaves the name out while it is not known", () => {
    expect(greeting(15, undefined, en.t)).toBe("Good afternoon");
  });
});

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
});
