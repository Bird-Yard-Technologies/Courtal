import { describe, expect, it } from "vitest";

import { parseUserAgent, withHints } from "./device";

const WEBKIT = "AppleWebKit/605.1.15 (KHTML, like Gecko)";
const BLINK = "AppleWebKit/537.36 (KHTML, like Gecko)";

describe("parseUserAgent", () => {
  it("reads Safari on an iPhone", () => {
    const ua = `Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) ${WEBKIT} Version/18.2 Mobile/15E148 Safari/604.1`;
    expect(parseUserAgent(ua)).toEqual({ device: "iPhone", os: "iOS 18.2", browser: "Safari 18.2" });
  });

  it("reads Chrome on an iPhone", () => {
    const ua = `Mozilla/5.0 (iPhone; CPU iPhone OS 17_6_1 like Mac OS X) ${WEBKIT} CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1`;
    expect(parseUserAgent(ua)).toEqual({ device: "iPhone", os: "iOS 17.6", browser: "Chrome 131" });
  });

  it("reads an iPad, also one that asks for desktop pages", () => {
    const tablet = `Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) ${WEBKIT} Version/17.0 Mobile/15E148 Safari/604.1`;
    expect(parseUserAgent(tablet)).toEqual({ device: "iPad", os: "iPadOS 17", browser: "Safari 17" });
    const desktop = `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${WEBKIT} Version/18.1 Safari/605.1.15`;
    expect(parseUserAgent(desktop, 5)).toEqual({ device: "iPad", os: "iPadOS", browser: "Safari 18.1" });
  });

  it("reads a Mac without its version, which browsers no longer tell", () => {
    const ua = `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${WEBKIT} Version/18.1 Safari/605.1.15`;
    expect(parseUserAgent(ua)).toEqual({ device: "Mac", os: "macOS", browser: "Safari 18.1" });
  });

  it("reads an Android phone's model when the browser gives it", () => {
    const ua = `Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A.240205.004) ${BLINK} Chrome/121.0.0.0 Mobile Safari/537.36`;
    expect(parseUserAgent(ua)).toEqual({ device: "Pixel 8", os: "Android 14", browser: "Chrome 121" });
    const samsung = `Mozilla/5.0 (Linux; Android 13; SAMSUNG SM-S918B) ${BLINK} SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36`;
    expect(parseUserAgent(samsung)).toEqual({
      device: "SAMSUNG SM-S918B",
      os: "Android 13",
      browser: "Samsung Internet 23",
    });
  });

  it("leaves the model out when Chrome hides it", () => {
    const ua = `Mozilla/5.0 (Linux; Android 10; K) ${BLINK} Chrome/131.0.0.0 Mobile Safari/537.36`;
    expect(parseUserAgent(ua)).toEqual({ device: undefined, os: "Android 10", browser: "Chrome 131" });
  });

  it("reads Firefox on Android", () => {
    const ua = "Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0";
    expect(parseUserAgent(ua)).toEqual({ device: undefined, os: "Android 14", browser: "Firefox 133" });
  });

  it("reads Windows, which says the same for 10 and 11", () => {
    const edge = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${BLINK} Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0`;
    expect(parseUserAgent(edge)).toEqual({ os: "Windows 10 or 11", browser: "Edge 131" });
    const firefox = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0";
    expect(parseUserAgent(firefox)).toEqual({ os: "Windows 10 or 11", browser: "Firefox 133" });
  });

  it("reads Linux and ChromeOS", () => {
    expect(parseUserAgent(`Mozilla/5.0 (X11; Linux x86_64) ${BLINK} Chrome/131.0.0.0 Safari/537.36`)).toEqual(
      {
        os: "Linux",
        browser: "Chrome 131",
      },
    );
    expect(
      parseUserAgent(`Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) ${BLINK} Chrome/131.0.0.0 Safari/537.36`),
    ).toEqual({ os: "ChromeOS", browser: "Chrome 131" });
  });

  it("says nothing it does not know", () => {
    expect(parseUserAgent("")).toEqual({ browser: undefined });
  });
});

describe("withHints", () => {
  const android = { device: undefined, os: "Android 10", browser: "Chrome 131" };

  it("takes the model and the real version on Android", () => {
    expect(withHints(android, { model: "Pixel 8", platform: "Android", platformVersion: "14.0.0" })).toEqual({
      device: "Pixel 8",
      os: "Android 14",
      browser: "Chrome 131",
    });
  });

  it("tells Windows 11 from Windows 10", () => {
    const windows = { os: "Windows 10 or 11", browser: "Chrome 131" };
    expect(withHints(windows, { model: "", platform: "Windows", platformVersion: "15.0.0" }).os).toBe(
      "Windows 11",
    );
    expect(withHints(windows, { model: "", platform: "Windows", platformVersion: "10.0.0" }).os).toBe(
      "Windows 10",
    );
  });

  it("adds the Mac's version", () => {
    const mac = { device: "Mac", os: "macOS", browser: "Chrome 131" };
    expect(withHints(mac, { platform: "macOS", platformVersion: "14.5.0" })).toEqual({
      device: "Mac",
      os: "macOS 14.5",
      browser: "Chrome 131",
    });
  });

  it("keeps what it had when the browser says nothing", () => {
    expect(withHints(android, {})).toEqual(android);
    expect(withHints(android, { platform: "Android", platformVersion: "" })).toEqual(android);
  });
});
