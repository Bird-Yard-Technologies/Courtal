import { describe, expect, it } from "vitest";

import { createApiClient } from "@/lib/api/client";

import { loadVenue } from "./venue";

const answering = (status: number, body: unknown) =>
  createApiClient("http://api.test", async () => Response.json(body, { status }));

describe("loading the venue", () => {
  it("gives the venue", async () => {
    const venue = { id: "1", name: "Baza demo Courtal", courts: [] };
    expect(await loadVenue(answering(200, venue))).toEqual({ status: "ready", venue });
  });

  it("tells an account without a venue from a session that ended and from a failure", async () => {
    expect(await loadVenue(answering(403, {}))).toEqual({ status: "none" });
    expect(await loadVenue(answering(401, {}))).toEqual({ status: "signed-out" });
    expect(await loadVenue(answering(500, {}))).toEqual({ status: "failed" });
    const unreachable = createApiClient("http://api.test", () => Promise.reject(new TypeError("offline")));
    expect(await loadVenue(unreachable)).toEqual({ status: "failed" });
  });
});
