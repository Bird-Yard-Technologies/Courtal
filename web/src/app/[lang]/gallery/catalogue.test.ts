import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { GALLERY, galleryEnabled } from "./catalogue";

const COMPONENTS = join(process.cwd(), "src", "components");

/** The components (capitalised value exports) of every folder's index.ts. */
function exportedComponents(): string[] {
  return readdirSync(COMPONENTS, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((dir) => {
      const index = readFileSync(join(COMPONENTS, dir.name, "index.ts"), "utf8");
      return [...index.matchAll(/export \{([^}]*)\}/g)].flatMap((m) =>
        m[1]
          .split(",")
          .map((name) => name.trim())
          .filter((name) => /^[A-Z][a-z]/.test(name)),
      );
    });
}

describe("the gallery", () => {
  it("lists every component in src/components", () => {
    const listed = new Set(GALLERY.flatMap((entry) => entry.components));
    const missing = exportedComponents().filter((name) => !listed.has(name));
    expect(missing).toEqual([]);
  });

  it("is served in development, and in production only when asked for", () => {
    expect(galleryEnabled({ NODE_ENV: "development" })).toBe(true);
    expect(galleryEnabled({ NODE_ENV: "production" })).toBe(false);
    expect(galleryEnabled({ NODE_ENV: "production", COURTAL_GALLERY: "on" })).toBe(true);
  });
});
