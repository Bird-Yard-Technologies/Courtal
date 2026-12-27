import { defineConfig, devices, type PlaywrightTestConfig } from "@playwright/test";

import type { Options } from "./e2e/fixtures";
import { MOCK_API_URL } from "./src/lib/config";

/**
 * End-to-end tests at the sizes in AGENTS.md section 7.
 *
 * Phone viewports are the area left under the browser's bars, not the whole screen. Playwright's device
 * profiles already do this where one exists (Pixel 7, iPhone 13, iPhone 15 Plus). For the two sizes with no
 * profile, the viewport takes off the same bars: 76 px for Chrome on Android (as Pixel 7: 915 to 839), and
 * 119 px for Safari on an iPhone with a home button (status bar, address bar and toolbar).
 *
 * By default the tests start the Prism mock server and a production build of the website. To test against
 * a running backend instead: E2E_API_URL=http://localhost:8080 npm run e2e
 */

const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE_URL = `http://localhost:${PORT}`;
const API_URL = process.env.E2E_API_URL ?? MOCK_API_URL;
const useMock = !process.env.E2E_API_URL;
const CI = !!process.env.CI;

/** Tests that only compare screens with kit/screenshots/ run in the `kit` project, and only there. */
const KIT_SPECS = /.*\.kit\.spec\.ts/;

type Project = NonNullable<PlaywrightTestConfig<Options>["projects"]>[number];

const phoneProjects: Project[] = [
  {
    name: "android-small",
    testIgnore: KIT_SPECS,
    use: {
      ...devices["Galaxy S24"],
      screen: { width: 360, height: 800 },
      viewport: { width: 360, height: 724 },
    },
  },
  {
    name: "iphone-small",
    testIgnore: KIT_SPECS,
    use: {
      ...devices["iPhone SE (3rd gen)"],
      screen: { width: 375, height: 667 },
      viewport: { width: 375, height: 548 },
    },
  },
  { name: "iphone-kit-size", testIgnore: KIT_SPECS, use: { ...devices["iPhone 13"] } },
  { name: "android-large", testIgnore: KIT_SPECS, use: { ...devices["Pixel 7"] } },
  { name: "iphone-large", testIgnore: KIT_SPECS, use: { ...devices["iPhone 15 Plus"] } },
  {
    name: "desktop",
    testIgnore: KIT_SPECS,
    use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
  },
];

export default defineConfig<Options>({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [["github"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE_URL,
    // Recording a trace takes about a quarter of a run. GitHub's runs keep no trace (web.yml uploads only the
    // HTML report, which its list reporter does not write), so they do not record one.
    trace: process.env.GITHUB_ACTIONS ? "off" : "retain-on-failure",
  },
  projects: [
    ...phoneProjects,
    // One run at 200% text zoom (AGENTS.md section 7).
    {
      name: "text-zoom-200",
      testIgnore: KIT_SPECS,
      use: { ...devices["Pixel 7"], textZoom: 2 },
    },
    // Exactly the size of the kit's screenshots (390 x 844 at 2x), only for comparing screens with them.
    {
      name: "kit",
      testMatch: KIT_SPECS,
      use: {
        ...devices["iPhone 13"],
        screen: { width: 390, height: 844 },
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
      },
    },
  ],
  webServer: [
    ...(useMock
      ? [
          {
            command: "npm --prefix ../api run mock",
            url: `${MOCK_API_URL}/api/v1/version`,
            reuseExistingServer: !CI,
            timeout: 60_000,
          },
        ]
      : []),
    {
      command: `npm run build && npm run start -- --port ${PORT}`,
      url: BASE_URL,
      // The gallery is part of the tests, so the build serves it (see src/app/[lang]/gallery/layout.tsx).
      // A made-up Google client id: the tests stand in for Google's script (e2e/auth.spec.ts).
      // A made-up Google Maps key, which turns the venue map on: the tests stand in for Google's map script
      // too (e2e/google.ts). CI builds the website itself (.github/workflows/web.yml); until that build has
      // the key as well, the map tests skip there (e2e/venue-map.spec.ts).
      env: {
        COURTAL_API_URL: API_URL,
        COURTAL_GALLERY: "on",
        // Blocks scripts that do not belong, so every test shows that the ones that do still run.
        COURTAL_SCRIPT_POLICY: "enforce",
        NEXT_PUBLIC_GOOGLE_CLIENT_ID: "e2e.apps.googleusercontent.com",
        NEXT_PUBLIC_GOOGLE_MAPS_KEY: "e2e-maps-key",
      },
      reuseExistingServer: !CI,
      timeout: 240_000,
    },
  ],
});
