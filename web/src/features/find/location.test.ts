import { afterEach, describe, expect, it, vi } from "vitest";

import { askLocation } from "./location";

type Success = (position: { coords: { latitude: number; longitude: number } }) => void;
type Failure = (error: { code: number }) => void;

/** Puts a device in the browser that answers the location question as `answer` says. */
function device(answer: (success: Success, failure: Failure) => void) {
  const getCurrentPosition = vi.fn((success: Success, failure: Failure) => answer(success, failure));
  vi.stubGlobal("navigator", { geolocation: { getCurrentPosition } });
  return getCurrentPosition;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("asking for the device's location (decision D7)", () => {
  it("gives the place when the player shares it", async () => {
    device((success) => success({ coords: { latitude: 46.7712, longitude: 23.6236 } }));
    expect(await askLocation()).toEqual({ lat: 46.7712, lng: 23.6236 });
  });

  it("gives nothing when the player refuses, or when the browser has blocked the site", async () => {
    // Both arrive as the same error: a blocked site answers at once, without showing its question.
    device((_, failure) => failure({ code: 1 }));
    expect(await askLocation()).toBeNull();
  });

  it("gives nothing when the device has no location or takes too long", async () => {
    device((_, failure) => failure({ code: 2 }));
    expect(await askLocation()).toBeNull();
    device((_, failure) => failure({ code: 3 }));
    expect(await askLocation()).toBeNull();
  });

  it("asks the browser every time, and remembers no answer", async () => {
    const asked = device((_, failure) => failure({ code: 1 }));
    await askLocation();
    await askLocation();
    expect(asked).toHaveBeenCalledTimes(2);
    // A rough, recent place is enough, and the browser is told how long to wait.
    expect((asked.mock.calls[0] as unknown[])[2]).toMatchObject({
      enableHighAccuracy: false,
      timeout: 10_000,
    });
  });

  it("stops waiting when the browser never answers", async () => {
    vi.useFakeTimers();
    device(() => {});
    const place = askLocation(5000);
    await vi.advanceTimersByTimeAsync(6000);
    expect(await place).toBeNull();
  });

  it("gives nothing in a browser without location, or when asking throws", async () => {
    vi.stubGlobal("navigator", {});
    expect(await askLocation()).toBeNull();
    device(() => {
      throw new Error("not allowed here");
    });
    expect(await askLocation()).toBeNull();
  });

  it("gives nothing for a place that is not a number", async () => {
    device((success) => success({ coords: { latitude: Number.NaN, longitude: 23.6 } }));
    expect(await askLocation()).toBeNull();
  });
});
