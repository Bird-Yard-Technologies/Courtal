import { describe, expect, it } from "vitest";

import en from "./en.json";
import { format, messagesFor } from "./messages";
import ro from "./ro.json";

type Tree = { [key: string]: string | Tree };

function entries(tree: Tree, prefix = ""): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string" ? [[`${prefix}${key}`, value]] : entries(value, `${prefix}${key}.`),
  );
}

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("translation files", () => {
  it("have the same keys in Romanian and English", () => {
    expect(entries(ro).map(([key]) => key)).toEqual(entries(en).map(([key]) => key));
  });

  it("have no empty texts, and the same placeholders in both languages", () => {
    const romanian = Object.fromEntries(entries(ro));
    for (const [key, text] of entries(en)) {
      expect(text.trim(), key).not.toBe("");
      expect(romanian[key].trim(), key).not.toBe("");
      expect(placeholders(romanian[key]), key).toEqual(placeholders(text));
    }
  });

  it("follow the copy rules: no middle dot, en or em dash, or exclamation mark (AGENTS.md section 4)", () => {
    for (const [key, text] of [...entries(en), ...entries(ro)]) {
      expect(text, key).not.toMatch(/[·–—!]/);
    }
  });

  it("are chosen by language", () => {
    expect(messagesFor("en").tabs.home).toBe("Home");
    expect(messagesFor("ro").tabs.home).toBe("Acasă");
  });
});

describe("format", () => {
  it("fills placeholders", () => {
    expect(format("Connected to {name} {version}.", { name: "Courtal", version: 3 })).toBe(
      "Connected to Courtal 3.",
    );
  });

  it("leaves a placeholder with no value as it is, so the gap shows", () => {
    expect(format("Hi {name}", {})).toBe("Hi {name}");
  });
});
