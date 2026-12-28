import { test as base, type Page } from "@playwright/test";

import { standInForGoogle, standInForGoogleMaps } from "./google";
import { standInForOpenFreeMap } from "./openfreemap";

export type Options = {
  /**
   * Browser text zoom: 2 is 200%. Simulated by scaling the root font size, which is what browser text
   * zoom does to a page whose text is sized in rem. Real text zoom on phones is checked by hand (E11-S7).
   */
  textZoom: number;
  /**
   * Whether the browser starts signed in: with the backend's session cookie, which opens the pages that
   * need an account (src/proxy.ts) and which the mock server asks for. Set it to false for a
   * signed-out visitor: `test.use({ signedIn: false })`.
   */
  signedIn: boolean;
};

/** Use this `test` in every spec, so each one also runs at 200% text zoom in the `text-zoom-200` project. */
export const test = base.extend<Options>({
  textZoom: [1, { option: true }],
  signedIn: [true, { option: true }],
  // The fixture callback is named `provide`, not Playwright's usual `use`, so the React Hooks lint rule
  // does not mistake it for React's `use`.
  page: async ({ page, textZoom, signedIn, baseURL }, provide) => {
    // The sign-in sheets load Google's script; a test may answer it differently with its own route.
    await standInForGoogle(page);
    // The venue map in Organise loads Google's map script: no test reaches Google for it either.
    await standInForGoogleMaps(page);
    // Outside our cities, the map behind Welcome and Home is drawn from OpenFreeMap's tiles: none from there either.
    await standInForOpenFreeMap(page);
    // What's happening on Home is empty unless a test fills it (e2e/feed.spec.ts): the mock server's
    // examples would otherwise add an achievement and a second row of games to every test that opens Home.
    await page.route(
      (url) => url.pathname === "/api/v1/feed" || url.pathname === "/api/v1/feed/games",
      (route) => route.fulfill({ json: { items: [], nextCursor: null } }),
    );
    // Your groups on the Games tab are empty unless a test fills them (e2e/groups.spec.ts), as above.
    await page.route(
      (url) => url.pathname === "/api/v1/me/groups",
      (route) => route.fulfill({ json: [] }),
    );
    // No court bookings either (e2e/court-booking.spec.ts).
    await page.route(
      (url) => url.pathname === "/api/v1/me/court-bookings",
      (route) => route.fulfill({ json: { items: [], nextCursor: null } }),
    );
    // They are free at any time (e2e/same-time.spec.ts).
    await page.route(
      (url) => url.pathname === "/api/v1/me/same-time",
      (route) => route.fulfill({ json: [] }),
    );
    // Nor a taken time they wait for.
    await page.route(
      (url) => url.pathname === "/api/v1/me/court-alerts",
      (route) => route.fulfill({ json: [] }),
    );
    // No WhatsApp on this server unless a test turns it on (e2e/whatsapp.spec.ts).
    await page.route(
      (url) => url.pathname === "/api/v1/me/whatsapp",
      (route) => route.fulfill({ json: { linkedAt: null, available: false, reminders: true } }),
    );
    // No voice assistant on this server unless a test turns it on (e2e/assistant.spec.ts).
    await page.route(
      (url) => url.pathname === "/api/v1/me/voice",
      (route) => route.fulfill({ json: { available: false, secondsLeft: 0, limit: null, resumesOn: null } }),
    );
    // No notifications unless a test has some (e2e/notification-list.spec.ts): the mock server's examples would
    // put a badge on Home's bell in every test.
    await page.route(
      (url) => url.pathname === "/api/v1/me/notifications",
      (route) => route.fulfill({ json: { items: [], nextCursor: null, unreadCount: 0 } }),
    );
    // Nobody owes the group anything unless a test says so (e2e/attendance.spec.ts).
    await page.route(
      (url) => /^\/api\/v1\/groups\/[^/]+\/unpaid$/.test(url.pathname),
      (route) => route.fulfill({ json: { totalRon: 0, members: [] } }),
    );
    if (signedIn && baseURL) {
      await page.context().addCookies([{ name: "courtal_session", value: "e2e", url: baseURL }]);
    }
    if (textZoom !== 1) {
      await page.addInitScript((zoom) => {
        const apply = () => {
          const style = document.createElement("style");
          style.dataset.e2eTextZoom = "";
          style.textContent = `html { font-size: ${zoom * 100}% !important; }`;
          document.head.appendChild(style);
        };
        if (document.head) apply();
        else document.addEventListener("DOMContentLoaded", apply, { once: true });
      }, textZoom);
    }
    // Wait for React to take the page over after every load, so no tap is lost (see HydrationMark.tsx).
    // Pages made with setContent have no marker and are left alone.
    for (const method of ["goto", "reload", "goBack", "goForward"] as const) {
      const original = page[method].bind(page) as (...args: unknown[]) => ReturnType<Page["goto"]>;
      (page as unknown as Record<string, unknown>)[method] = async (...args: unknown[]) => {
        const response = await original(...args);
        if (new URL(page.url()).origin === new URL(baseURL ?? page.url()).origin) {
          await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
        }
        return response;
      };
    }
    await provide(page);
  },
});

export { expect } from "@playwright/test";
