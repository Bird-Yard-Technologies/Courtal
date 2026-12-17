import { afterEach, describe, expect, it, vi } from "vitest";

import en from "@/i18n/en.json";
import ro from "@/i18n/ro.json";

import { parseReportParam, REASONS, reportParam } from "./safety-api";

afterEach(() => vi.restoreAllMocks());

describe("the report sheet's address", () => {
  it("names a player or a message, and reads it back", () => {
    const player = { kind: "player", userId: "5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4" } as const;
    const message = { kind: "message", messageId: "7c1e3a5b-9d2f-4e6a-8b0c-2d4f6a8c0e1b" } as const;
    expect(reportParam(player)).toBe("player:5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4");
    expect(parseReportParam(reportParam(player))).toEqual(player);
    expect(parseReportParam(reportParam(message))).toEqual(message);
    const notes = { kind: "notes", gameId: "9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c" } as const;
    expect(parseReportParam(reportParam(notes))).toEqual(notes);
  });

  it("ignores anything else", () => {
    expect(parseReportParam(undefined)).toBeNull();
    expect(parseReportParam("game:42")).toBeNull();
    expect(parseReportParam("player:")).toBeNull();
  });
});

describe("the reasons", () => {
  it("are the contract's four, each labelled in both languages", () => {
    expect(REASONS).toEqual(["harassment", "offensive", "spam", "other"]);
    for (const reason of REASONS) {
      expect(en.safety.reasons[reason]).toBeTruthy();
      expect(ro.safety.reasons[reason]).toBeTruthy();
    }
  });
});
