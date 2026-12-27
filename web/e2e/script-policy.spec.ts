import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";

// Scripts that somebody got into a page do not run (COURTAL-293). Every other test runs with the same policy, so
// they show that Courtal's own scripts still do.

/** Opens a page as it would be with something added to it by an attacker, and with its own headers. */
async function openWith(page: Page, address: string, added: string) {
  await page.route("https://bad.example/**", (route) =>
    route.fulfill({ contentType: "text/javascript", body: "window.injected = 'elsewhere'" }),
  );
  let policy = "";
  await page.route(
    (url) => url.pathname === address,
    async (route) => {
      if (!route.request().isNavigationRequest()) return route.fallback();
      const response = await route.fetch();
      policy = response.headers()["content-security-policy"] ?? "";
      const body = (await response.text()).replace(/<body[^>]*>/, (tag) => tag + added);
      return route.fulfill({ response, body });
    },
  );
  await page.goto(address);
  return policy;
}

const injected = (page: Page) => page.evaluate(() => (window as { injected?: string }).injected);
const HANDLER = `<img src="data:," alt="" onerror="window.injected = 'handler'">`;
const ELSEWHERE = `<script src="https://bad.example/x.js"></script>`;

for (const address of ["/courts", "/welcome"]) {
  test(`an injected script does not run on ${address}`, async ({ page }) => {
    const policy = await openWith(
      page,
      address,
      `<script>window.injected = "inline"</script>${HANDLER}${ELSEWHERE}`,
    );
    expect(policy).toContain("'sha256-");
    expect(policy).not.toContain("unsafe-inline");
    // Courtal's own scripts did: buttons work once the page is live.
    await expect(page.getByRole("button").first()).toBeVisible();
    await page.waitForLoadState("load");
    expect(await injected(page)).toBeUndefined();
  });
}

test("on an invite, handlers and scripts from other addresses do not run", async ({ page }) => {
  const policy = await openWith(page, "/g/7KQ2", HANDLER + ELSEWHERE);
  expect(policy).toContain("script-src-attr 'none'");
  await page.waitForLoadState("load");
  expect(await injected(page)).toBeUndefined();
});
