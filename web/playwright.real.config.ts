import { defineConfig, devices } from "@playwright/test";

/**
 * The main journeys against the real backend (COURTAL-296), on the private test copy: start it first with
 * `python infra/test-copy/test-copy.py start`. Nothing here is made up by the tests, and it never touches courtal.ro.
 *
 *     npm run e2e:real
 */
export default defineConfig({
  testDir: "./e2e-real",
  forbidOnly: !!process.env.CI,
  // The journeys share one database and wait for each other's emails: one after the other.
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:8388",
    locale: "en-GB",
    actionTimeout: 20_000,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] }, testIgnore: /calendar/ },
    { name: "calendar", use: { ...devices["Desktop Chrome"], locale: "ro-RO" }, testMatch: /calendar/ },
  ],
});
