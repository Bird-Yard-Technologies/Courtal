/**
 * The device, operating system and browser a bug report carries, read from the browser. Nothing here
 * identifies the person: it is what every request already tells the server, made readable.
 */
export type DeviceInfo = { device?: string; os?: string; browser?: string };

/** "18_2" or "18.2.1" as "18.2": the first two numbers, and one when the second is 0 or missing. */
function shortVersion(raw: string | undefined): string {
  const [major, minor] = (raw ?? "").split(/[._]/);
  if (!major) return "";
  return minor && minor !== "0" ? `${major}.${minor}` : major;
}

const BROWSERS: readonly [RegExp, string][] = [
  [/(?:EdgiOS|EdgA|Edg)\/([\d.]+)/, "Edge"],
  [/OPR\/([\d.]+)/, "Opera"],
  [/SamsungBrowser\/([\d.]+)/, "Samsung Internet"],
  [/(?:FxiOS|Firefox)\/([\d.]+)/, "Firefox"],
  [/(?:CriOS|Chrome)\/([\d.]+)/, "Chrome"],
  [/Version\/([\d.]+).*Safari\//, "Safari"],
];

function browserOf(ua: string): string | undefined {
  for (const [pattern, name] of BROWSERS) {
    const version = pattern.exec(ua)?.[1];
    // Safari says "18.2"; the others are known by their first number.
    if (version) return `${name} ${name === "Safari" ? shortVersion(version) : version.split(".")[0]}`;
  }
  return undefined;
}

/**
 * Reads a user agent string. `touchPoints` tells an iPad that asks for desktop pages from a Mac: both say
 * "Macintosh".
 *
 * Browsers no longer say everything there: Chrome on Android gives the model as "K", and Macs always say
 * 10.15.7. What is not known is left out.
 */
export function parseUserAgent(ua: string, touchPoints = 0): DeviceInfo {
  const browser = browserOf(ua);

  if (/iPhone|iPod/.test(ua)) {
    return { device: "iPhone", os: `iOS ${shortVersion(/OS (\d+(?:_\d+)*)/.exec(ua)?.[1])}`.trim(), browser };
  }
  if (/iPad/.test(ua)) {
    return {
      device: "iPad",
      os: `iPadOS ${shortVersion(/OS (\d+(?:_\d+)*)/.exec(ua)?.[1])}`.trim(),
      browser,
    };
  }
  if (/Macintosh/.test(ua)) {
    return touchPoints > 1
      ? { device: "iPad", os: "iPadOS", browser }
      : { device: "Mac", os: "macOS", browser };
  }
  const android = /Android ([\d.]+)?/.exec(ua);
  if (android) {
    const model = /Android [\d.]+; ([^;)]+?)(?: Build\/[^;)]*)?[;)]/.exec(ua)?.[1]?.trim();
    const known =
      model && model !== "K" && !/^(wv|Mobile|Tablet)$/.test(model) && !/^[a-z]{2}-[a-z]{2}$/i.test(model);
    return { device: known ? model : undefined, os: `Android ${shortVersion(android[1])}`.trim(), browser };
  }
  const windows = /Windows NT ([\d.]+)/.exec(ua)?.[1];
  // Windows 11 also says "NT 10.0": the browser's own details tell them apart, where it has them.
  if (windows) return { os: windows === "10.0" ? "Windows 10 or 11" : `Windows NT ${windows}`, browser };
  if (/CrOS/.test(ua)) return { os: "ChromeOS", browser };
  if (/Linux/.test(ua)) return { os: "Linux", browser };
  return { browser };
}

/** What Chromium browsers say when asked (User-Agent Client Hints). */
type Hints = { model?: string; platform?: string; platformVersion?: string };
type HintSource = { getHighEntropyValues(hints: string[]): Promise<Hints> };

/** Adds what the browser's own details know better than the user agent string: the model and the version. */
export function withHints(info: DeviceInfo, hints: Hints): DeviceInfo {
  const next = { ...info };
  if (hints.model) next.device = hints.model;
  const major = Number((hints.platformVersion ?? "").split(".")[0]);
  if (hints.platform === "Android" && major) next.os = `Android ${shortVersion(hints.platformVersion)}`;
  if (hints.platform === "Windows" && major) next.os = major >= 13 ? "Windows 11" : "Windows 10";
  if (hints.platform === "macOS" && major) next.os = `macOS ${shortVersion(hints.platformVersion)}`;
  return next;
}

/** Keeps each value inside what the API takes. */
function capped(info: DeviceInfo): DeviceInfo {
  return {
    device: info.device?.slice(0, 200) || undefined,
    os: info.os?.slice(0, 100) || undefined,
    browser: info.browser?.slice(0, 100) || undefined,
  };
}

/** This browser's device, operating system and browser. Never fails: what cannot be read is left out. */
export async function deviceInfo(): Promise<DeviceInfo> {
  if (typeof navigator === "undefined") return {};
  let info = parseUserAgent(navigator.userAgent, navigator.maxTouchPoints);
  const source = (navigator as Navigator & { userAgentData?: HintSource }).userAgentData;
  if (source?.getHighEntropyValues) {
    try {
      info = withHints(info, await source.getHighEntropyValues(["model", "platform", "platformVersion"]));
    } catch {
      // The browser may refuse: the user agent string's answer stands.
    }
  }
  return capped(info);
}

/** The website's version, set when it is built (next.config.ts). */
export const APP_VERSION = (process.env.NEXT_PUBLIC_APP_VERSION ?? "").trim().slice(0, 50);
