import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "@/lib/api/client";
import { currentMe, resetMe } from "@/lib/me";

import { changeEmail, setPassword } from "./account-api";

vi.mock("@/lib/api/browser", () => ({ browserApi: () => undefined, csrfHeaders: async () => ({}) }));

const problem = (type: string, status: number, field?: string) =>
  new Response(
    JSON.stringify({
      type: `https://courtal.app/problems/${type}`,
      status,
      errors: field ? [{ field, message: "x" }] : undefined,
    }),
    { status, headers: { "Content-Type": "application/problem+json" } },
  );

describe("the Account sheet's calls", () => {
  let request: Request | undefined;
  const answering = (response: Response | Error) =>
    createApiClient("http://localhost", async (input) => {
      request = input as Request;
      if (response instanceof Error) throw response;
      return response;
    });
  beforeEach(() => {
    request = undefined;
    resetMe();
  });
  afterEach(() => resetMe());

  it("asks for a link to the new email", async () => {
    expect(await changeEmail(" nou@example.com ", answering(new Response(null, { status: 202 })))).toBe(
      "sent",
    );
    expect(`${request!.method} ${new URL(request!.url).pathname}`).toBe("POST /api/v1/me/email");
    expect(await request!.json()).toEqual({ email: "nou@example.com" });
  });

  it("tells why the email was refused", async () => {
    expect(await changeEmail("a@b.ro", answering(problem("validation", 400, "email")))).toBe("invalid");
    expect(await changeEmail("a@b.ro", answering(problem("email-taken", 409)))).toBe("taken");
    expect(await changeEmail("a@b.ro", answering(problem("too-many-requests", 429)))).toBe("too-many");
    expect(await changeEmail("a@b.ro", answering(problem("server-error", 500)))).toBe("failed");
    expect(await changeEmail("a@b.ro", answering(new TypeError("offline")))).toBe("failed");
  });

  it("changes the password and takes over the new session's user", async () => {
    const user = { id: "me", signInMethods: ["google", "email"] };
    const answer = new Response(
      JSON.stringify({ user, newUser: false, accessTokenExpiresAt: new Date(Date.now() + 900_000) }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
    expect(await setPassword({ current: "old-password", next: "new-password" }, answering(answer))).toBe(
      "done",
    );
    expect(`${request!.method} ${new URL(request!.url).pathname}`).toBe("PUT /api/v1/me/password");
    expect(await request!.json()).toEqual({ currentPassword: "old-password", newPassword: "new-password" });
    expect(currentMe()).toEqual(user);
  });

  it("sends no current password for an account that has none", async () => {
    await setPassword({ next: "new-password" }, answering(problem("validation", 400, "newPassword")));
    expect(await request!.json()).toEqual({ newPassword: "new-password" });
  });

  it("tells a wrong current password from a weak new one", async () => {
    const set = (response: Response | Error) => setPassword({ current: "a", next: "b" }, answering(response));
    expect(await set(problem("validation", 400, "currentPassword"))).toBe("wrong");
    expect(await set(problem("validation", 400, "newPassword"))).toBe("weak");
    expect(await set(problem("too-many-requests", 429))).toBe("too-many");
    expect(await set(problem("server-error", 500))).toBe("failed");
    expect(await set(new TypeError("offline"))).toBe("failed");
    expect(currentMe()).toBeUndefined();
  });
});
