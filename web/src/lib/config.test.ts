import { afterEach, describe, expect, it, vi } from "vitest";

import { apiUrl, DEFAULT_API_URL, resolveApiUrl } from "./config";

describe("resolveApiUrl", () => {
  it("uses the local backend when nothing is set", () => {
    expect(resolveApiUrl(undefined)).toBe(DEFAULT_API_URL);
    expect(resolveApiUrl("   ")).toBe(DEFAULT_API_URL);
  });

  it("keeps a valid address and drops trailing slashes", () => {
    expect(resolveApiUrl("http://localhost:4010/")).toBe("http://localhost:4010");
    expect(resolveApiUrl("https://api.example.test/base//")).toBe("https://api.example.test/base");
  });

  it("rejects an address that is not an http or https URL", () => {
    expect(() => resolveApiUrl("localhost:8080")).toThrow(/http:\/\/ or https:\/\//);
    expect(() => resolveApiUrl("not a url")).toThrow(/not a valid URL/);
  });
});

describe("apiUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reads COURTAL_API_URL", () => {
    vi.stubEnv("COURTAL_API_URL", "http://localhost:4010");
    expect(apiUrl()).toBe("http://localhost:4010");
  });
});
