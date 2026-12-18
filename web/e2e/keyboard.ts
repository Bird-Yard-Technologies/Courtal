import type { Locator, Page } from "@playwright/test";

/**
 * Presses Tab until `target` has focus, as a person using the keyboard does, and fails if it never does.
 * Shift+Tab with `backwards`.
 */
export async function tabTo(page: Page, target: Locator, { backwards = false, most = 40 } = {}) {
  for (let i = 0; i < most; i++) {
    if (await target.evaluate((element) => element === document.activeElement).catch(() => false)) return;
    await page.keyboard.press(backwards ? "Shift+Tab" : "Tab");
  }
  throw new Error(`Tab never reached ${target}`);
}
