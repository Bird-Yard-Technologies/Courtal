import { afterEach, describe, expect, it, vi } from "vitest";

import {
  GOOGLE_SCRIPT,
  googleScale,
  googleWidth,
  loadGoogle,
  onGoogleCredential,
  resetGoogle,
} from "./google";

const script = () => document.head.querySelector<HTMLScriptElement>(`script[src^="${GOOGLE_SCRIPT}"]`);

afterEach(() => {
  script()?.remove();
  delete window.google;
  resetGoogle();
  vi.useRealTimers();
});

describe("the size of Google's button", () => {
  it("asks for the width that fills the box once scaled to its height", () => {
    // 54 px high buttons: Google's 40 px button is scaled 1.35 times.
    expect(googleWidth(350, 54)).toBe(259);
    expect(googleScale({ width: 350, height: 54 }, { width: 259, height: 40 })).toBeCloseTo(1.35, 2);
  });

  it("stays within the widths Google draws", () => {
    expect(googleWidth(700, 54)).toBe(400);
    expect(googleWidth(200, 54)).toBe(200);
  });

  it("never makes the button wider than the box", () => {
    // 200% text zoom on a phone: the box is 108 px high and 372 px wide, Google's button at least 200.
    const scale = googleScale({ width: 372, height: 108 }, { width: 200, height: 40 });
    expect(scale).toBeCloseTo(1.86, 2);
    expect(200 * scale).toBeLessThanOrEqual(372);
  });

  it("leaves the button alone until both sizes are known", () => {
    expect(googleScale({ width: 0, height: 54 }, { width: 259, height: 40 })).toBe(1);
    expect(googleScale({ width: 350, height: 54 }, { width: 0, height: 0 })).toBe(1);
  });
});

describe("loadGoogle", () => {
  it("cannot be used without a client id, and loads nothing", async () => {
    expect(await loadGoogle("en", "")).toBeNull();
    expect(script()).toBeNull();
  });

  it("loads Google's script once, in the page's language, and hands the ID token to the open sheet", async () => {
    const initialize = vi.fn();
    const first = loadGoogle("ro", "client-1");
    const second = loadGoogle("ro", "client-1");
    expect(document.head.querySelectorAll(`script[src^="${GOOGLE_SCRIPT}"]`)).toHaveLength(1);
    expect(script()!.src).toBe(`${GOOGLE_SCRIPT}?hl=ro`);

    window.google = { accounts: { id: { initialize, renderButton: vi.fn() } } };
    script()!.onload!(new Event("load"));
    expect(await first).toBe(window.google.accounts!.id);
    expect(await second).toBe(window.google.accounts!.id);
    expect(initialize).toHaveBeenCalledOnce();
    expect(initialize.mock.calls[0][0].client_id).toBe("client-1");

    const got = vi.fn();
    const stop = onGoogleCredential(got);
    initialize.mock.calls[0][0].callback({ credential: "id-token" });
    initialize.mock.calls[0][0].callback({});
    expect(got.mock.calls).toEqual([["id-token"]]);
    stop();
    initialize.mock.calls[0][0].callback({ credential: "late" });
    expect(got).toHaveBeenCalledOnce();
  });

  it("says so when the script cannot be loaded, and tries again the next time", async () => {
    const failed = loadGoogle("en", "client-1");
    script()!.onerror!(new Event("error"));
    expect(await failed).toBeNull();
    expect(script()).toBeNull();

    void loadGoogle("en", "client-1");
    expect(script()).not.toBeNull();
  });

  it("gives up when the script takes too long", async () => {
    vi.useFakeTimers();
    const slow = loadGoogle("en", "client-1");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await slow).toBeNull();
    expect(script()).toBeNull();
  });
});
