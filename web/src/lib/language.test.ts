import { describe, expect, it } from "vitest";

import { pickLanguage } from "./language";

describe("pickLanguage", () => {
  it("picks Romanian when the browser's first language is Romanian", () => {
    expect(pickLanguage("ro-RO,ro;q=0.9,en-US;q=0.8,en;q=0.7")).toBe("ro");
    expect(pickLanguage("ro")).toBe("ro");
  });

  it("picks English for any other first language", () => {
    expect(pickLanguage("en-GB,en;q=0.9,ro;q=0.8")).toBe("en");
    expect(pickLanguage("hu-HU,hu;q=0.9,ro;q=0.8")).toBe("en");
    expect(pickLanguage("de")).toBe("en");
  });

  it("follows the quality values, not only the order", () => {
    expect(pickLanguage("en;q=0.5,ro;q=0.9")).toBe("ro");
  });

  it("falls back to English when the header is missing or empty", () => {
    expect(pickLanguage(null)).toBe("en");
    expect(pickLanguage(undefined)).toBe("en");
    expect(pickLanguage("")).toBe("en");
    expect(pickLanguage("*")).toBe("en");
  });
});
