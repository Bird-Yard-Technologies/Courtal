import { describe, expect, it } from "vitest";

import { createApiClient, fetchVersion } from "./client";

function fakeFetch(respond: (request: Request) => Response | Promise<Response>) {
  const calls: string[] = [];
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init);
    calls.push(`${request.method} ${request.url}`);
    return respond(request);
  }) as typeof fetch;
  return { impl, calls };
}

describe("fetchVersion", () => {
  it("calls GET /api/v1/version on the given base address", async () => {
    const version = { name: "courtal-backend", version: "0.0.1-SNAPSHOT", builtAt: "2026-12-08T09:30:00Z" };
    const fetch = fakeFetch(() => Response.json(version));

    const result = await fetchVersion(createApiClient("http://localhost:4010", fetch.impl));

    expect(fetch.calls).toEqual(["GET http://localhost:4010/api/v1/version"]);
    expect(result).toEqual({ ok: true, version });
  });

  it("reports a problem+json error as not ok", async () => {
    const fetch = fakeFetch(
      () =>
        new Response(
          JSON.stringify({ type: "https://courtal.app/problems/internal", title: "x", status: 500 }),
          {
            status: 500,
            headers: { "Content-Type": "application/problem+json" },
          },
        ),
    );

    expect(await fetchVersion(createApiClient("http://localhost:8080", fetch.impl))).toEqual({ ok: false });
  });

  it("reports an unreachable backend as not ok instead of throwing", async () => {
    const fetch = fakeFetch(() => {
      throw new TypeError("fetch failed");
    });

    expect(await fetchVersion(createApiClient("http://localhost:8080", fetch.impl))).toEqual({ ok: false });
  });
});
