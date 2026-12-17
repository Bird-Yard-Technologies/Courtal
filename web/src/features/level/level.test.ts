import { describe, expect, it } from "vitest";

import {
  chosenAnswers,
  levelBars,
  levelText,
  movedLevel,
  moveRange,
  sportInText,
  tenths,
  type LevelSurvey,
} from "./level";

const SURVEY: LevelSurvey = {
  sportId: "tennis",
  version: 1,
  questions: [
    {
      id: "placement",
      text: "Where would you place yourself in tennis?",
      scored: true,
      note: null,
      showIf: null,
      answers: [
        { id: "starting", text: "I am just starting", description: null, positionId: null },
        { id: "intermediate", text: "Intermediate", description: null, positionId: null },
      ],
    },
    {
      id: "rally",
      text: "In a rally from the baseline...",
      scored: true,
      note: null,
      showIf: null,
      answers: [
        { id: "1", text: "I rarely get the ball back over the net", description: null, positionId: null },
        { id: "3", text: "I rally steadily", description: null, positionId: null },
      ],
    },
  ],
};

describe("levelText", () => {
  it("always shows one decimal, with a comma in Romanian", () => {
    expect(levelText(3.4, "en")).toBe("3.4");
    expect(levelText(4, "en")).toBe("4.0");
    expect(levelText(0, "en")).toBe("0.0");
    expect(levelText(3.4, "ro")).toBe("3,4");
    expect(levelText(0.5, "ro")).toBe("0,5");
  });

  it("is not thrown by how fractions are stored", () => {
    expect(levelText(3.4 + 0.3, "en")).toBe("3.7");
    expect(tenths(0.1 + 0.2)).toBe(3);
  });
});

describe("the slider", () => {
  it("goes half a level each way", () => {
    expect(moveRange(3.4)).toEqual({ min: -5, max: 5 });
  });

  it("stops where the scale ends", () => {
    expect(moveRange(0.3)).toEqual({ min: -3, max: 5 });
    expect(moveRange(6.8)).toEqual({ min: -5, max: 2 });
    expect(moveRange(0)).toEqual({ min: 0, max: 5 });
    expect(moveRange(7)).toEqual({ min: -5, max: 0 });
  });

  it("gives the level for where it is", () => {
    expect(movedLevel(3.4, 3)).toBe(3.7);
    expect(movedLevel(3.4, -5)).toBe(2.9);
    expect(movedLevel(5.8, 5)).toBe(6.3);
    expect(movedLevel(3.4, 0)).toBe(3.4);
  });
});

describe("levelBars", () => {
  it("lights one bar per whole level reached, at least one and at most seven", () => {
    expect([0, 0.9, 1, 3.4, 5.8, 6, 7].map(levelBars)).toEqual([1, 1, 2, 4, 6, 7, 7]);
  });
});

describe("chosenAnswers", () => {
  it("lists the answers in the survey's order once every question has one", () => {
    expect(chosenAnswers(SURVEY, { rally: "3", placement: "intermediate" })).toEqual([
      { questionId: "placement", answerId: "intermediate" },
      { questionId: "rally", answerId: "3" },
    ]);
  });

  it("gives nothing while a question has no answer", () => {
    expect(chosenAnswers(SURVEY, { placement: "intermediate" })).toBeNull();
    expect(chosenAnswers(SURVEY, {})).toBeNull();
  });

  it("does not send an answer that is not one of the question's", () => {
    expect(chosenAnswers(SURVEY, { placement: "intermediate", rally: "9" })).toBeNull();
  });
});

describe("sportInText", () => {
  it("writes the sport in lower case, for the sheet's title", () => {
    expect(sportInText("Tennis", "en")).toBe("tennis");
    expect(sportInText("Tenis", "ro")).toBe("tenis");
  });
});
