import { describe, expect, it, vi } from "vitest";

import type { ApiClient } from "@/lib/api/client";

import { answerInvitation, joinGroup, validGroupCode } from "./group-invite-api";

vi.mock("@/lib/api/browser", () => ({ csrfHeaders: async () => ({}) }));

/** A client whose POST answers as given. */
function client(status: number, body?: unknown): ApiClient {
  const answer = async () => ({
    data: status < 300 ? body : undefined,
    error: status >= 300 ? body : undefined,
    response: new Response(null, { status: status === 204 ? 204 : status }),
  });
  return { POST: vi.fn(answer), GET: vi.fn(answer) } as unknown as ApiClient;
}

const problem = (type: string) => ({ type: `https://courtal.app/problems/${type}` });

describe("the group link", () => {
  it("takes codes of letters and digits", () => {
    expect(validGroupCode("V6MR")).toBe(true);
    expect(validGroupCode("v6mr")).toBe(true);
    expect(validGroupCode("V6/MR")).toBe(false);
    expect(validGroupCode("")).toBe(false);
  });

  it("says whether joining made a member or a request", async () => {
    expect(await joinGroup(client(200, { groupId: "g", status: "member" }), "V6MR")).toEqual({
      kind: "member",
    });
    expect(await joinGroup(client(200, { groupId: "g", status: "requested" }), "V6MR")).toEqual({
      kind: "requested",
    });
  });

  it("tells a declined or removed person from one already in", async () => {
    expect(await joinGroup(client(409, problem("request-declined")), "V6MR")).toEqual({ kind: "declined" });
    expect(await joinGroup(client(409, problem("already-member")), "V6MR")).toEqual({ kind: "already" });
    expect(await joinGroup(client(401, problem("unauthorized")), "V6MR")).toEqual({ kind: "sign-in" });
    expect(await joinGroup(client(404, problem("group-invite-not-found")), "V6MR")).toEqual({ kind: "gone" });
  });

  it("accepts or declines an invitation", async () => {
    expect(await answerInvitation(client(200, {}), "g", true)).toEqual({ kind: "member" });
    expect(await answerInvitation(client(204), "g", false)).toEqual({ kind: "declined" });
    expect(await answerInvitation(client(404, problem("invitation-not-found")), "g", true)).toEqual({
      kind: "gone",
    });
  });
});
