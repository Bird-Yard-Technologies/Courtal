import { describe, expect, it } from "vitest";

import { fieldErrors, fieldRoot, firstOf, lockedAfter } from "./form-steps";

const ORDER = ["days", "times", "distance"] as const;
type Part = (typeof ORDER)[number];

describe("lockedAfter", () => {
  it("greys out every part after the first incomplete one", () => {
    expect(lockedAfter(ORDER, { days: "x", times: "y" })).toEqual(["times", "distance"]);
    expect(lockedAfter(ORDER, { times: "y" })).toEqual(["distance"]);
  });

  it("greys out nothing when the form is complete, or only its last part is missing", () => {
    expect(lockedAfter(ORDER, {})).toEqual([]);
    expect(lockedAfter(ORDER, { distance: "z" })).toEqual([]);
  });
});

describe("firstOf", () => {
  it("is the first part with something to show, in the form's order", () => {
    expect(firstOf(ORDER, { distance: "z", times: "y" })).toBe("times");
    expect(firstOf(ORDER, {})).toBeNull();
  });
});

describe("fieldErrors", () => {
  const partOf = (field: string): Part | null =>
    fieldRoot(field) === "days" ? "days" : fieldRoot(field) === "timeWindowIds" ? "times" : null;

  it("gives each part the API's message for its field", () => {
    const problem = {
      type: "https://courtal.app/problems/validation",
      status: 400,
      errors: [
        { field: "days[0]", message: "This day has passed." },
        { field: "timeWindowIds", message: "Pick a time." },
      ],
    };
    expect(fieldErrors(problem, partOf)).toEqual({ days: "This day has passed.", times: "Pick a time." });
  });

  it("keeps the first message for a part, and leaves out fields the form has no part for", () => {
    const problem = {
      errors: [
        { field: "sportId", message: "Unknown sport." },
        { field: "days[0]", message: "This day has passed." },
        { field: "days[1]", message: "Too far ahead." },
      ],
    };
    expect(fieldErrors(problem, partOf)).toEqual({ days: "This day has passed." });
  });

  it("finds nothing in a problem without field errors, or in no problem at all", () => {
    expect(fieldErrors({ type: "x", status: 400 }, partOf)).toEqual({});
    expect(fieldErrors({ errors: [{ field: "days" }, { message: "No field." }, null] }, partOf)).toEqual({});
    expect(fieldErrors(undefined, partOf)).toEqual({});
  });
});

describe("fieldRoot", () => {
  it("is the field's name without an index or what is inside it", () => {
    expect(fieldRoot("days")).toBe("days");
    expect(fieldRoot("days[2]")).toBe("days");
    expect(fieldRoot("hoursByDay[0].hours")).toBe("hoursByDay");
    expect(fieldRoot("near.lat")).toBe("near");
  });
});
