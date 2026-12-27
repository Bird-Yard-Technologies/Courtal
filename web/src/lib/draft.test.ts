import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { forgetDrafts, keepDraft, readDraft } from "./draft";

describe("what someone was filling in (COURTAL-319)", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.useRealTimers());

  it("comes back for the same person only, for a week", () => {
    vi.useFakeTimers({ now: new Date("2026-12-27T10:00:00Z") });
    keepDraft("organise", "ana", { notes: "water" });
    expect(readDraft("organise", "ana")).toEqual({ notes: "water" });
    expect(readDraft("organise", "mihai")).toBeNull();
    vi.setSystemTime(new Date("2027-01-04T10:00:00Z"));
    expect(readDraft("organise", "ana")).toBeNull();
  });

  it("is forgotten when it is done, and all of it on signing out", () => {
    window.localStorage.setItem("courtal.session", "{}");
    keepDraft("a", "ana", 1);
    keepDraft("b", "ana", 2);
    keepDraft("a", "ana", null);
    expect(readDraft("a", "ana")).toBeNull();
    forgetDrafts();
    expect(readDraft("b", "ana")).toBeNull();
    expect(window.localStorage.getItem("courtal.session")).toBe("{}");
  });

  it("survives text it did not write", () => {
    window.localStorage.setItem("courtal.draft.organise", "{oops");
    expect(readDraft("organise", "ana")).toBeNull();
  });
});
