// @vitest-environment node
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { ALL_TOKENS } from "@/app/[lang]/gallery/tokens/tokens";

const tokensCss = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");
const designSystem = readFileSync(new URL("../../../kit/docs/02-design-system.md", import.meta.url), "utf8");

/** The custom properties declared in the first :root block, with their values in lower case. */
function rootTokens(css: string): Map<string, string> {
  const root = css.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
  const tokens = new Map<string, string>();
  for (const [, name, value] of root.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    tokens.set(
      name,
      value
        .replace(/\/\*.*?\*\//g, "")
        .trim()
        .toLowerCase(),
    );
  }
  return tokens;
}

/** The hex colours in a Markdown table whose heading row starts with `firstHeader`. */
function hexesInTable(markdown: string, firstHeader: string): string[] {
  const start = markdown.indexOf(`\n| ${firstHeader} |`) + 1;
  if (start === 0) throw new Error(`No table starting with "${firstHeader}"`);
  const table = markdown.slice(start).split(/\n(?!\|)/)[0];
  return [...table.matchAll(/`?(#[0-9A-Fa-f]{6})`?/g)].map(([, hex]) => hex.toLowerCase());
}

const tokens = rootTokens(tokensCss);
const values = new Set(tokens.values());

describe("design tokens", () => {
  it("declares the tokens the tokens page lists, and no others", () => {
    expect([...tokens.keys()].sort()).toEqual([...ALL_TOKENS].sort());
  });

  it("has a token for every colour in the design system's colour table, except sun", () => {
    const colours = hexesInTable(designSystem, "Token").filter((hex) => hex !== "#ffd23f");
    expect(colours.length).toBeGreaterThanOrEqual(9);
    for (const hex of colours) expect(values, hex).toContain(hex);
  });

  it("has a token for every one-off colour the prototype uses", () => {
    const oneOffs = hexesInTable(designSystem, "Hex");
    expect(oneOffs.length).toBeGreaterThanOrEqual(8);
    for (const hex of oneOffs) expect(values, hex).toContain(hex);
  });

  it("does not offer sun yellow, which is for marketing only", () => {
    expect(tokensCss.toLowerCase()).not.toContain("#ffd23f");
    expect([...tokens.keys()].some((name) => name.includes("sun"))).toBe(false);
  });

  it("does not offer the unused dark tab bar colour", () => {
    expect(tokensCss.toLowerCase()).not.toContain("#9db5af");
  });

  it("uses the design system's radii and motion", () => {
    expect(tokens.get("--radius-button")).toBe("14px");
    expect(tokens.get("--radius-chip")).toBe("12px");
    expect(tokens.get("--radius-sheet")).toBe("38px");
    expect(tokens.get("--radius-tab-bar")).toBe("32px");
    expect(tokens.get("--duration-sheet")).toBe("0.45s");
    expect(tokens.get("--duration-switch")).toBe("0.22s");
  });

  it("is light mode only", () => {
    expect(tokensCss).toMatch(/color-scheme:\s*light;/);
    expect(tokensCss).not.toMatch(/prefers-color-scheme/);
  });

  it("removes motion when the user asks for less", () => {
    const reduced =
      tokensCss.match(/@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
    expect(reduced).toMatch(/--duration-sheet:\s*0\.01ms/);
    expect(reduced).toMatch(/--duration-switch:\s*0\.01ms/);
    expect(reduced).toMatch(/transition-duration:\s*0\.01ms !important/);
  });
});
