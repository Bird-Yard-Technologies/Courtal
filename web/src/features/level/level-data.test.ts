import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "@/lib/api/client";
import { currentMe, loadMe, resetMe, type Me } from "@/lib/me";

import type { PlayerLevel } from "./level";
import { loadSurvey, moveLevel, refreshPositions, sendSurvey, setMyLevel } from "./level-data";

// The browser client, with an address Node can fetch and whatever `fetch` the test stubs.
vi.mock("@/lib/api/browser", () => {
  const client = createApiClient("http://localhost", (input) => globalThis.fetch(input));
  return { browserApi: () => client, csrfHeaders: async () => ({}) };
});

const ME: Me = {
  id: "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63",
  email: "iarina@example.com",
  emailConfirmedAt: null,
  firstName: "Iarina",
  lastName: null,
  cityId: "cluj",
  place: null,
  location: null,
  mainSport: "tennis",
  language: "en",
  languageSetByHand: false,
  avatarUrl: null,
  sports: [
    { sportId: "tennis", levelId: "int", preferredPositionId: null },
    { sportId: "football", levelId: "beg", preferredPositionId: "def" },
  ],
  signInMethods: ["email"],
  createdAt: "2026-11-01T10:00:00Z",
};

const level = (sportId: string, value: number, adjustment = 0): PlayerLevel => ({
  sportId,
  level: value,
  surveyLevel: value - adjustment,
  adjustment,
  band: { from: Math.floor(value), name: "Intermediate", description: "You control most situations." },
  surveyedAt: "2026-12-14T10:00:00Z",
  surveyVersion: 1,
  currentSurveyVersion: 1,
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("level data", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    resetMe();
    fetchMock = vi.fn().mockResolvedValueOnce(json(ME));
    vi.stubGlobal("fetch", fetchMock);
    await loadMe();
    fetchMock.mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const sent = async () => {
    const request = fetchMock.mock.calls[0][0] as Request;
    const body = request.method === "GET" ? null : await request.json();
    return { call: `${request.method} ${new URL(request.url).pathname}`, body };
  };

  it("asks for a sport's survey", async () => {
    const survey = { sportId: "padel", questions: [] };
    fetchMock.mockResolvedValueOnce(json(survey));
    expect(await loadSurvey("padel")).toEqual(survey);
    expect((await sent()).call).toBe("GET /api/v1/level-surveys/padel");
  });

  it("gives nothing when the survey cannot be loaded", async () => {
    fetchMock.mockResolvedValueOnce(json({ status: 500 }, 500));
    expect(await loadSurvey("padel")).toBeNull();
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    expect(await loadSurvey("padel")).toBeNull();
  });

  it("sends the answers and gets the level", async () => {
    fetchMock.mockResolvedValueOnce(json(level("tennis", 3.4)));
    const answers = [{ questionId: "placement", answerId: "intermediate" }];
    expect(await sendSurvey("tennis", 2, answers)).toMatchObject({ sportId: "tennis", level: 3.4 });
    expect(await sent()).toEqual({
      call: "POST /api/v1/me/levels/tennis/survey",
      body: { version: 2, answers },
    });
  });

  it("moves the level by an adjustment", async () => {
    fetchMock.mockResolvedValueOnce(json(level("tennis", 3.7, 0.3)));
    expect(await moveLevel("tennis", 0.3)).toMatchObject({ level: 3.7, adjustment: 0.3 });
    expect(await sent()).toEqual({ call: "PATCH /api/v1/me/levels/tennis", body: { adjustment: 0.3 } });
  });

  it("says when the survey changed since it was loaded", async () => {
    fetchMock.mockResolvedValueOnce(json({ type: "survey-changed", status: 409 }, 409));
    expect(await sendSurvey("tennis", 1, [])).toBe("changed");
  });

  it("gives nothing when sending or moving fails", async () => {
    fetchMock.mockResolvedValue(json({ status: 500 }, 500));
    expect(await sendSurvey("tennis", 1, [])).toBeNull();
    fetchMock.mockResolvedValue(json({ status: 409 }, 409));
    expect(await moveLevel("tennis", 0.3)).toBeNull();
  });

  describe("setMyLevel", () => {
    it("puts the level on the sport in your profile, and leaves the rest as it was", () => {
      setMyLevel(level("football", 2.1));
      expect(currentMe()?.sports).toEqual([
        { sportId: "tennis", levelId: "int", preferredPositionId: null },
        { sportId: "football", levelId: "beg", level: 2.1, preferredPositionId: "def" },
      ]);
    });

    it("adds a sport that was not on your profile, as the survey does", () => {
      setMyLevel(level("padel", 3.4));
      expect(currentMe()?.sports.at(-1)).toEqual({
        sportId: "padel",
        levelId: null,
        level: 3.4,
        preferredPositionId: null,
      });
    });

    it("replaces the level when you move it or take the survey again", () => {
      setMyLevel(level("tennis", 3.4));
      setMyLevel(level("tennis", 3.9, 0.5));
      expect(currentMe()?.sports[0]).toMatchObject({ sportId: "tennis", level: 3.9 });
      expect(currentMe()?.sports).toHaveLength(2);
    });
  });

  describe("refreshPositions", () => {
    it("takes the position a survey answer set, and keeps the levels that are here", async () => {
      setMyLevel(level("tennis", 3.4));
      const sports = [ME.sports[0], { ...ME.sports[1], preferredPositionId: "gk" }];
      fetchMock.mockResolvedValueOnce(json({ ...ME, sports }));
      await refreshPositions();
      expect(currentMe()?.sports).toEqual([
        { sportId: "tennis", levelId: "int", level: 3.4, preferredPositionId: null },
        { sportId: "football", levelId: "beg", preferredPositionId: "gk" },
      ]);
    });

    it("changes nothing when the profile cannot be loaded", async () => {
      fetchMock.mockResolvedValueOnce(json({ status: 500 }, 500));
      await refreshPositions();
      fetchMock.mockRejectedValueOnce(new TypeError("offline"));
      await refreshPositions();
      expect(currentMe()).toEqual(ME);
    });
  });
});
