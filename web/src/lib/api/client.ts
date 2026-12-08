import createClient from "openapi-fetch";

import type { components, paths } from "./schema";

/** A typed client for every endpoint in `api/openapi.yaml`. */
export type ApiClient = ReturnType<typeof createApiClient>;

export type Version = components["schemas"]["Version"];

/**
 * Creates a client for the Courtal API.
 *
 * @param baseUrl the backend address on the server (see `apiUrl()`), or `""` in the browser, where requests
 *   go to the website's own `/api` path.
 * @param fetchImpl a replacement `fetch`, for tests.
 */
export function createApiClient(baseUrl: string, fetchImpl?: typeof fetch) {
  return createClient<paths>({ baseUrl, ...(fetchImpl ? { fetch: fetchImpl } : {}) });
}

export type VersionResult = { ok: true; version: Version } | { ok: false };

/** Asks the backend which version is running. Never throws: an unreachable backend is `{ ok: false }`. */
export async function fetchVersion(client: ApiClient): Promise<VersionResult> {
  try {
    const { data } = await client.GET("/api/v1/version");
    return data ? { ok: true, version: data } : { ok: false };
  } catch {
    return { ok: false };
  }
}
