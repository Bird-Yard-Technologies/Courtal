import { beforeEach, describe, expect, it } from "vitest";

import { knownStatus, listLoaded, noteStatus, resetKnownStatuses } from "./my-status";

const GAME = "9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c";

describe("noteStatus", () => {
  beforeEach(() => resetKnownStatuses());

  it("tells when the organiser accepted a request you were waiting on, once", () => {
    expect(noteStatus(GAME, "requested")).toBe(false);
    expect(noteStatus(GAME, "accepted")).toBe(true);
    expect(noteStatus(GAME, "accepted")).toBe(false);
  });

  it("remembers the wait across visits, in the browser", () => {
    noteStatus(GAME, "requested");
    expect(window.localStorage.getItem("courtal:waiting-games")).toContain(GAME);
  });

  it("shows on the cards until a list asked for later arrives", () => {
    expect(knownStatus(GAME)).toBeUndefined();
    const before = performance.now() - 1;
    noteStatus(GAME, "requested");
    expect(knownStatus(GAME)).toBe("requested");
    // A list that was already on its way when you asked: what the sheet saw is newer.
    listLoaded(before);
    expect(knownStatus(GAME)).toBe("requested");
    // A list asked for afterwards knows better, such as that the organiser has accepted you since.
    listLoaded(performance.now() + 1);
    expect(knownStatus(GAME)).toBeUndefined();
    // The wait is still remembered, for the accept message.
    expect(noteStatus(GAME, "accepted")).toBe(true);
  });

  it("does not tell when you were already in", () => {
    expect(noteStatus(GAME, "accepted")).toBe(false);
  });

  it("forgets the wait when you cancel or are declined", () => {
    noteStatus(GAME, "requested");
    noteStatus(GAME, null);
    expect(noteStatus(GAME, "accepted")).toBe(false);
    expect(window.localStorage.getItem("courtal:waiting-games")).toBeNull();
  });
});
