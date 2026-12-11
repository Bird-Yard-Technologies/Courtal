import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "@/lib/api/client";
import { currentMe, loadMe, resetMe, type Me } from "@/lib/me";

import { leaveGame, saveLevel } from "./profile-data";

// The browser client, with an address Node can fetch and whatever `fetch` the test stubs.
vi.mock("@/lib/api/browser", () => {
  const client = createApiClient("http://localhost", (input) => globalThis.fetch(input));
  return { browserApi: () => client, csrfHeaders: async () => ({}) };
});

const ME: Me = {
  id: "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63",
  email: "iarina@example.com",
  firstName: "Iarina",
  lastName: null,
  cityId: "cluj",
  mainSport: "tennis",
  language: "en",
  avatarUrl: null,
  sports: [
    { sportId: "tennis", levelId: "int", preferredPositionId: null },
    { sportId: "football", levelId: "beg", preferredPositionId: null },
  ],
  signInMethods: ["email"],
  createdAt: "2026-11-01T10:00:00Z",
};
const GAME = "7a1e0c52-3b9d-4f6a-8e21-5c4d3b2a1f90";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const level = (sportId: string) => currentMe()?.sports.find((sport) => sport.sportId === sportId)?.levelId;

describe("profile data", () => {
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

  const calls = () => fetchMock.mock.calls.map(([input]) => input as Request);
  const requests = () => calls().map((request) => `${request.method} ${new URL(request.url).pathname}`);

  describe("saveLevel", () => {
    it("shows the level at once and saves the whole list", async () => {
      fetchMock.mockImplementation(async (input: Request) => json({ ...ME, sports: await input.json() }));
      const saving = saveLevel("tennis", "adv");
      expect(level("tennis")).toBe("adv");
      expect(await saving).toBe(true);
      expect(requests()).toEqual(["PUT /api/v1/me/sports"]);
      expect(level("tennis")).toBe("adv");
    });

    it("saves one after the other, each with every level set so far", async () => {
      const bodies: unknown[] = [];
      let inFlight = 0;
      let most = 0;
      fetchMock.mockImplementation(async (input: Request) => {
        inFlight += 1;
        most = Math.max(most, inFlight);
        bodies.push(await input.json());
        await new Promise((resolve) => setTimeout(resolve, 5));
        inFlight -= 1;
        return json(ME);
      });
      const [first, second] = await Promise.all([saveLevel("tennis", "adv"), saveLevel("football", "int")]);
      expect([first, second]).toEqual([true, true]);
      expect(most).toBe(1);
      // The second save does not undo the first: it has both levels.
      expect(bodies[1]).toEqual({
        sports: [
          { sportId: "tennis", levelId: "adv", preferredPositionId: null },
          { sportId: "football", levelId: "int", preferredPositionId: null },
        ],
      });
    });

    it("puts back only the level that was not saved", async () => {
      fetchMock.mockResolvedValueOnce(json({ status: 500 }, 500)).mockImplementation(async () => json(ME));
      const [first, second] = await Promise.all([saveLevel("tennis", "adv"), saveLevel("football", "int")]);
      expect([first, second]).toEqual([false, true]);
      expect(level("tennis")).toBe("int");
      // Set while the first save was on its way: it stays.
      expect(level("football")).toBe("int");
    });

    it("leaves a level alone that was changed again since", async () => {
      fetchMock.mockResolvedValueOnce(json({ status: 500 }, 500)).mockImplementation(async () => json(ME));
      const [first, second] = await Promise.all([saveLevel("tennis", "adv"), saveLevel("tennis", "beg")]);
      expect([first, second]).toEqual([false, true]);
      expect(level("tennis")).toBe("beg");
    });

    it("takes a sport off again when adding it with a level could not be saved", async () => {
      fetchMock.mockRejectedValue(new TypeError("offline"));
      expect(await saveLevel("padel", "beg")).toBe(false);
      expect(currentMe()?.sports.map((sport) => sport.sportId)).toEqual(["tennis", "football"]);
    });
  });

  describe("leaveGame", () => {
    const answers = (detail: Response | null, spot: Response) =>
      fetchMock.mockImplementation(async (input: Request) => (input.method === "GET" ? detail! : spot));

    it("cancels a request that is still a request", async () => {
      answers(json({ id: GAME, myStatus: "requested" }), new Response(null, { status: 204 }));
      expect(await leaveGame(GAME, "requested")).toBe("done");
      expect(requests()).toEqual([
        `GET /api/v1/games/${GAME}/detail`,
        `DELETE /api/v1/games/${GAME}/my-spot`,
      ]);
    });

    it("does not leave a game whose request was accepted in the meantime", async () => {
      answers(json({ id: GAME, myStatus: "accepted" }), new Response(null, { status: 204 }));
      expect(await leaveGame(GAME, "requested")).toBe("accepted");
      expect(requests()).toEqual([`GET /api/v1/games/${GAME}/detail`]);
    });

    it("says a request is gone when it was declined or the game no longer exists", async () => {
      answers(json({ id: GAME, myStatus: null }), new Response(null, { status: 204 }));
      expect(await leaveGame(GAME, "requested")).toBe("gone");
      answers(json({ status: 404 }, 404), new Response(null, { status: 204 }));
      expect(await leaveGame(GAME, "requested")).toBe("gone");
      expect(requests().some((request) => request.startsWith("DELETE"))).toBe(false);
    });

    it("leaves a game you are in without checking first", async () => {
      answers(null, new Response(null, { status: 204 }));
      expect(await leaveGame(GAME, "accepted")).toBe("done");
      expect(requests()).toEqual([`DELETE /api/v1/games/${GAME}/my-spot`]);
    });

    it("tells nothing left to leave from a failure", async () => {
      answers(null, json({ type: "https://courtal.app/problems/nothing-to-cancel", status: 409 }, 409));
      expect(await leaveGame(GAME, "accepted")).toBe("gone");
      answers(null, json({ status: 404 }, 404));
      expect(await leaveGame(GAME, "accepted")).toBe("gone");
      answers(null, json({ status: 500 }, 500));
      expect(await leaveGame(GAME, "accepted")).toBe("failed");
      answers(json({ status: 500 }, 500), new Response(null, { status: 204 }));
      expect(await leaveGame(GAME, "requested")).toBe("failed");
      fetchMock.mockRejectedValue(new TypeError("offline"));
      expect(await leaveGame(GAME, "accepted")).toBe("failed");
    });
  });
});
