import type { Browser, Page } from "@playwright/test";

import { expect } from "@playwright/test";

/* The private test copy's addresses and made-up accounts (infra/test-copy/test-copy.py). */
export const CALENDAR = "http://management.localhost:8388";
export const MAIL = "http://localhost:8325";
export const PASSWORD = "test-copy-1234";

export const sheet = (page: Page, name: string) => page.locator(`dialog[data-sheet="${name}"]`);

export async function opened(page: Page, name: string) {
  await expect(sheet(page, name)).toHaveAttribute("data-state", "open");
  return sheet(page, name);
}

/** Every load waits for React, so no tap is lost. */
export async function go(page: Page, address: string) {
  await page.goto(address);
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
}

export async function signIn(page: Page, email: string) {
  await go(page, "/welcome");
  await page.getByRole("button", { name: "I have an account", exact: true }).click();
  const form = await opened(page, "signin");
  await form.getByRole("textbox", { name: "Email" }).fill(email);
  await form.getByRole("textbox", { name: "Password" }).fill(PASSWORD);
  await form.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Find a match" })).toBeVisible();
}

/** Somebody else, on their own device, in English. */
export async function another(browser: Browser, email: string) {
  const context = await browser.newContext({ locale: "en-GB" });
  const page = await context.newPage();
  await signIn(page, email);
  return page;
}

/** The first link of this kind in the newest email to this address. */
export async function linkInEmail(to: string, path: string): Promise<string> {
  let link = "";
  await expect
    .poll(
      async () => {
        const query = encodeURIComponent(`to:"${to}"`);
        const found = await (await fetch(`${MAIL}/api/v1/search?query=${query}`)).json();
        for (const { ID } of found.messages as { ID: string }[]) {
          const { Text } = await (await fetch(`${MAIL}/api/v1/message/${ID}`)).json();
          const match = (Text as string).match(new RegExp(`http\\S*/${path}\\S*`));
          if (match) return (link = match[0]);
        }
        return "";
      },
      { message: `an email to ${to} with a link to ${path}` },
    )
    .not.toBe("");
  return link;
}
