import { describe, expect, it } from "vitest";

import { messagesFor } from "@/i18n/messages";

import type { OpenGame } from "../games/card";

import { appended, cheerLabel, gamesFor, replaced, toggled, type FeedItem } from "./feed";

const item = (id: string, changes: Partial<FeedItem> = {}): FeedItem => ({
  id,
  kind: "achievement",
  at: "2026-12-13T20:40:00Z",
  sportId: "tennis",
  person: { userId: "7a9c1e3f-5b7d-4f9a-b1c3-d5e7f9a1b3c5", firstName: "Mara", initial: "M", isMe: false },
  badge: { id: "full_squad", title: "Full squad", iconPath: "M12 3l8 3" },
  title: "Mara earned Full squad",
  subtitle: "Tennis doubles at Clujana",
  cheers: 12,
  cheeredByMe: false,
  ...changes,
});

describe("cheering", () => {
  it("counts my cheer at once, and takes it back at once", () => {
    const cheered = toggled(item("a"));
    expect(cheered).toMatchObject({ cheers: 13, cheeredByMe: true });
    expect(toggled(cheered)).toMatchObject({ cheers: 12, cheeredByMe: false });
  });

  it("never shows a count below zero", () => {
    expect(toggled(item("a", { cheers: 0, cheeredByMe: true })).cheers).toBe(0);
  });

  it("labels the button as in the prototype, in both languages", () => {
    expect(cheerLabel(12, messagesFor("en").home)).toBe("Cheer 12");
    expect(cheerLabel(0, messagesFor("ro").home)).toBe("Bravo 0");
  });
});

describe("the list", () => {
  it("replaces an item with its newer copy and leaves the others", () => {
    const items = [item("a"), item("b")];
    const next = replaced(items, item("b", { cheers: 20 }));
    expect(next.map((one) => one.cheers)).toEqual([12, 20]);
    expect(replaced(items, item("c"))).toEqual(items);
  });

  it("adds the next page without showing an item twice", () => {
    const next = appended([item("a"), item("b")], [item("b"), item("c")]);
    expect(next.map((one) => one.id)).toEqual(["a", "b", "c"]);
  });
});

describe("the matching games", () => {
  const games = [
    { id: "1", sportId: "tennis" },
    { id: "2", sportId: "football" },
  ] as OpenGame[];

  it("follow the main sport", () => {
    expect(gamesFor(games, "all")).toHaveLength(2);
    expect(gamesFor(games, "tennis").map((game) => game.id)).toEqual(["1"]);
    expect(gamesFor(games, "padel")).toEqual([]);
  });
});
