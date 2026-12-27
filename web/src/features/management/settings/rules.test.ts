import { expect, it } from "vitest";

import { amountOf, cancelChoices, lengthChoices, toggleLength } from "./rules";

it("keeps a venue's own values among the choices", () => {
  expect(cancelChoices(300)).toContain(300);
  expect(cancelChoices(240)).toEqual([0, 60, 120, 240, 480, 720, 1440, 2880]);
  expect(lengthChoices([45, 60])).toEqual([30, 45, 60, 90, 120, 150, 180]);
});

it("adds and removes lengths, and always keeps one", () => {
  expect(toggleLength([60, 120], 90)).toEqual([60, 90, 120]);
  expect(toggleLength([60, 90], 60)).toEqual([90]);
  expect(toggleLength([90], 90)).toEqual([90]);
});

it("says minutes in the largest whole unit", () => {
  expect([30, 60, 90, 240, 1440, 2880].map(amountOf)).toEqual([
    { unit: "minutes", n: 30 },
    { unit: "hours", n: 1 },
    { unit: "minutes", n: 90 },
    { unit: "hours", n: 4 },
    { unit: "days", n: 1 },
    { unit: "days", n: 2 },
  ]);
});
