import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "./api/client";
import { currentMe, loadMe, resetMe, setMainSport, setMe, type Me } from "./me";

// The browser client, with an address Node can fetch and whatever `fetch` the test stubs.
vi.mock("./api/browser", () => {
  const client = createApiClient("http://localhost", (input) => globalThis.fetch(input));
  return { browserApi: () => client, csrfHeaders: async () => ({}) };
});

const ME = {
  id: "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63",
  email: "andrei.pop@example.com",
  emailConfirmedAt: null,
  firstName: "Andrei",
  lastName: "Pop",
  cityId: "cluj",
  place: null,
  location: null,
  mainSport: "football",
  language: "ro",
  languageSetByHand: false,
  avatarUrl: null,
  sports: [],
  signInMethods: ["email"],
  createdAt: "2026-11-01T10:00:00Z",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("me", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    resetMe();
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const requests = () =>
    fetchMock.mock.calls.map(([input]) => {
      const request = input as Request;
      return `${request.method} ${new URL(request.url).pathname}`;
    });

  it("loads the user once", async () => {
    fetchMock.mockResolvedValue(json(ME));
    const [first, second] = await Promise.all([loadMe(), loadMe()]);
    expect(first).toEqual({ status: "ready", me: ME });
    expect(second).toEqual(first);
    expect(requests()).toEqual(["GET /api/v1/me"]);
  });

  it("tells a signed-out visitor from a failure", async () => {
    fetchMock.mockResolvedValue(json({ status: 401 }, 401));
    expect((await loadMe()).status).toBe("signed-out");
    resetMe();
    fetchMock.mockRejectedValue(new TypeError("offline"));
    expect((await loadMe()).status).toBe("failed");
  });

  it("shows a changed user, and forgets the user when asked", async () => {
    fetchMock.mockImplementation(async () => json(ME));
    expect(currentMe()).toBeUndefined();
    await loadMe();
    expect(currentMe()).toEqual(ME);
    setMe({ ...(ME as Me), firstName: "Andi" });
    expect((await loadMe()).me?.firstName).toBe("Andi");
    resetMe();
    expect(currentMe()).toBeUndefined();
    // The next screen loads the user again.
    expect((await loadMe()).me?.firstName).toBe("Andrei");
    expect(requests()).toEqual(["GET /api/v1/me", "GET /api/v1/me"]);
  });

  it("saves the main sport to the profile", async () => {
    fetchMock.mockResolvedValueOnce(json(ME));
    await loadMe();
    fetchMock.mockImplementation(async (input: Request) =>
      input.method === "PATCH" ? json({ ...ME, mainSport: "tennis" }) : json(ME),
    );
    expect(await setMainSport("tennis")).toBe(true);
    const patch = fetchMock.mock.calls.map(([r]) => r as Request).find((r) => r.method === "PATCH")!;
    expect(await patch.json()).toEqual({ mainSport: "tennis" });
    expect((await loadMe()).me?.mainSport).toBe("tennis");
  });

  it("goes back to the sport before when saving fails", async () => {
    fetchMock.mockResolvedValueOnce(json(ME));
    await loadMe();
    fetchMock.mockImplementation(async (input: Request) =>
      input.method === "PATCH" ? json({ status: 500 }, 500) : json(ME),
    );
    expect(await setMainSport("tennis")).toBe(false);
    expect((await loadMe()).me?.mainSport).toBe("football");
  });
});
