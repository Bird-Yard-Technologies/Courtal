import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "@/lib/api/client";
import { currentMe, loadMe, resetMe, type Me } from "@/lib/me";

import { withSport } from "./profile";
import { changeSports, leaveGame } from "./profile-data";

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
    { sportId: "football", levelId: "beg", preferredPositionId: null },
  ],
  signInMethods: ["email"],
  createdAt: "2026-11-01T10:00:00Z",
};
const GAME = "7a1e0c52-3b9d-4f6a-8e21-5c4d3b2a1f90";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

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

  describe("changeSports", () => {
    it("starts from the sports the backend has now, so a newer position is not sent back as null", async () => {
      // A survey answer or another device set the position after this page loaded.
      const now = { ...ME, sports: [ME.sports[0], { ...ME.sports[1], preferredPositionId: "gk" }] };
      let sent: Me["sports"] = [];
      fetchMock.mockImplementation(async (input: Request) => {
        if (input.method === "GET") return json(now);
        sent = ((await input.json()) as { sports: Me["sports"] }).sports;
        return json({ ...now, sports: sent });
      });
      expect(await changeSports((sports) => withSport(sports, "padel"))).toBe(true);
      expect(requests()).toEqual(["GET /api/v1/me", "PUT /api/v1/me/sports"]);
      expect(sent).toEqual([...now.sports, { sportId: "padel", levelId: null, preferredPositionId: null }]);
      expect(currentMe()?.sports).toEqual(sent);
    });

    it("sends nothing when the sports cannot be read, and says when they are not saved", async () => {
      fetchMock.mockImplementation(async () => json({ status: 500 }, 500));
      expect(await changeSports((sports) => sports)).toBe(false);
      expect(requests()).toEqual(["GET /api/v1/me"]);
      fetchMock.mockImplementation(async (input: Request) =>
        input.method === "GET" ? json(ME) : json({ status: 500 }, 500),
      );
      expect(await changeSports((sports) => sports)).toBe(false);
      fetchMock.mockRejectedValue(new TypeError("offline"));
      expect(await changeSports((sports) => sports)).toBe(false);
      expect(currentMe()?.sports).toEqual(ME.sports);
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
