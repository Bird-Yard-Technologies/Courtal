import { afterEach, describe, expect, it, vi } from "vitest";

import { csrfHeaders } from "./browser";
import { createApiClient } from "./client";

function clearCookies() {
  for (const part of document.cookie.split(";")) {
    const name = part.split("=")[0].trim();
    if (name) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  }
}

describe("the CSRF header", () => {
  afterEach(clearCookies);

  it("sends the cookie's value back", async () => {
    document.cookie = "XSRF-TOKEN=abc%3D1; path=/";
    const fetch = vi.fn();
    expect(await csrfHeaders(createApiClient("http://api.test", fetch))).toEqual({ "X-XSRF-TOKEN": "abc=1" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("asks the backend for the cookie the first time", async () => {
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = input instanceof Request ? input.url : String(input);
      expect(new URL(url).pathname).toBe("/api/v1/auth/csrf");
      document.cookie = "XSRF-TOKEN=fresh; path=/";
      return new Response(null, { status: 204 });
    });
    expect(await csrfHeaders(createApiClient("http://api.test", fetch))).toEqual({ "X-XSRF-TOKEN": "fresh" });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("sends no header when the backend sets no cookie or cannot be reached", async () => {
    const fetch = vi.fn(async () => {
      throw new TypeError("offline");
    });
    expect(await csrfHeaders(createApiClient("http://api.test", fetch))).toEqual({});
  });
});
