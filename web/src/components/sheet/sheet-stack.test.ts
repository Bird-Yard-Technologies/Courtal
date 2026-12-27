import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { parseEntry } from "./sheet-stack";

/** A fresh copy of the store, which counts the sheets it opened, read with the page's URL as it is now. */
async function freshStore() {
  vi.resetModules();
  return import("./sheet-stack");
}

describe("parseEntry", () => {
  it("splits a sheet's name from its parameter", () => {
    expect(parseEntry("game:42")).toEqual({ name: "game", param: "42" });
    expect(parseEntry("player:a:b")).toEqual({ name: "player", param: "a:b" });
    expect(parseEntry("chats")).toEqual({ name: "chats", param: undefined });
  });
});

describe("the sheet stack in the URL", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("adds sheets on top, keeps other parameters and keeps colons readable", async () => {
    window.history.replaceState(null, "", "/games?day=3");
    const { openSheet, useSheetStack } = await freshStore();
    const { result } = renderHook(() => useSheetStack());
    expect(result.current).toEqual([]);

    act(() => openSheet("game:42"));
    act(() => openSheet("player:7"));
    expect(window.location.search).toBe("?day=3&sheet=game:42&sheet=player:7");
    expect(result.current).toEqual(["game:42", "player:7"]);
  });

  it("closes a sheet that came with the page by replacing the URL, not by going back", async () => {
    window.history.replaceState(null, "", "/games?sheet=game:42&sheet=player:7");
    const { closeSheet, useSheetStack } = await freshStore();
    const length = window.history.length;
    const { result } = renderHook(() => useSheetStack());

    act(() => closeSheet());
    expect(window.location.search).toBe("?sheet=game:42");
    expect(result.current).toEqual(["game:42"]);
    act(() => closeSheet());
    expect(window.location.search).toBe("");
    expect(window.history.length).toBe(length);
  });

  it("replaces the top sheet in its own history entry, as Create game does with the Share sheet", async () => {
    const { openSheet, replaceSheet, useSheetStack } = await freshStore();
    const { result } = renderHook(() => useSheetStack());

    act(() => openSheet("organise"));
    const length = window.history.length;
    act(() => replaceSheet("share:7"));
    expect(window.location.search).toBe("?sheet=share:7");
    expect(result.current).toEqual(["share:7"]);
    expect(window.history.length).toBe(length);
  });

  it("gives each step of a sheet its own entry, and closes the sheet from any of them (COURTAL-319)", async () => {
    const { backSheetSteps, closeSheet, openSheet, pushSheetStep, useSheetStack, useSheetStep } =
      await freshStore();
    const { result } = renderHook(() => ({ step: useSheetStep(), stack: useSheetStack() }));
    const moved = async (go: () => void) => {
      const there = new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
      await act(async () => {
        go();
        await there;
      });
    };
    act(() => openSheet("level:tennis"));
    act(() => pushSheetStep(1));
    act(() => pushSheetStep(2));
    expect(window.location.search).toBe("?sheet=level:tennis");
    expect(result.current).toEqual({ step: 2, stack: ["level:tennis"] });
    await moved(() => window.history.back());
    expect(result.current.step).toBe(1);
    await moved(() => backSheetSteps());
    expect(result.current).toEqual({ step: 0, stack: ["level:tennis"] });

    act(() => pushSheetStep(1));
    act(() => pushSheetStep(2));
    await moved(closeSheet);
    expect(result.current).toEqual({ step: 0, stack: [] });
  });
});
