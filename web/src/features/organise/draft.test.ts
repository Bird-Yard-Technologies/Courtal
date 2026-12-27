import { describe, expect, it } from "vitest";

import { getOrganiseReference } from "@/lib/reference";

import { isFilledIn, usableDraft } from "./draft";
import { initialState } from "./form";

const reference = getOrganiseReference("en");
const TODAY = "2026-12-27";
const filled = {
  ...initialState(reference, "tennis", "cluj"),
  day: "2026-12-29",
  time: "19:00",
  days: ["2026-12-26", "2026-12-28"],
  notes: "Bring water",
  draft: "Vla",
  adding: 0,
};

describe("a kept game (COURTAL-319)", () => {
  it("comes back as it was, without days that have passed", () => {
    const kept = JSON.parse(JSON.stringify({ state: filled, preset: "have" }));
    expect(usableDraft(reference, kept, TODAY)).toEqual({
      preset: "have",
      state: { ...filled, days: ["2026-12-28"], draft: "", adding: null },
    });
    expect(usableDraft(reference, kept, "2026-12-30")?.state).toMatchObject({ day: null, days: [] });
  });

  it("starts what an older form did not have as in a new one", () => {
    const { lateCancelHours, ...older } = filled;
    expect(lateCancelHours).toBeNull();
    expect(usableDraft(reference, { state: older }, TODAY)?.state.lateCancelHours).toBeNull();
  });

  it("is forgotten when it does not fit the form any more", () => {
    for (const kept of [
      null,
      "text",
      {},
      { state: { ...filled, sportId: "curling" } },
      { state: { ...filled, formatId: "9v9" } },
      { state: { ...filled, slots: [] } },
      { state: { ...filled, days: null } },
    ]) {
      expect(usableDraft(reference, kept, TODAY)).toBeNull();
    }
  });

  it("counts as filled in only once something is chosen", () => {
    expect(isFilledIn(reference, initialState(reference, "football", "cluj"))).toBe(false);
    expect(isFilledIn(reference, filled)).toBe(true);
  });
});
