import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

const PAGE = "/gallery/sheets";

const sheet = (page: Page, name: string) => page.locator(`dialog[data-sheet="${name}"]`);
const isDesktop = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

async function expectOpen(page: Page, name: string) {
  await expect(sheet(page, name)).toHaveAttribute("data-state", "open");
  // Let the slide finish before measuring.
  await page.waitForTimeout(500);
}

async function expectClosed(page: Page, name: string) {
  await expect(sheet(page, name)).toHaveCount(0);
}

/**
 * Opens the demo sheet with a click, or with the keyboard. Focus only goes back to the opener when the
 * opener had focus, and Safari does not focus buttons on a click, so focus tests use the keyboard.
 */
async function openDemo(page: Page, how: "click" | "keyboard" = "click") {
  await page.goto(PAGE);
  const button = page.getByRole("button", { name: "Open a sheet" });
  if (how === "click") await button.click();
  else {
    await button.focus();
    await page.keyboard.press("Enter");
  }
  await expectOpen(page, "demo");
}

/** Drags the grabber down by `distance` px with the mouse, at about a finger's pace (12 steps of 16 ms). */
async function dragGrabber(page: Page, name: string, distance: number) {
  const box = (await sheet(page, name).getByRole("button", { name: "Close" }).first().boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= 12; step++) {
    await page.mouse.move(x, y + (distance * step) / 12);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
}

test.describe("sheets", () => {
  test("open as a dialog named by their title, with focus inside and the URL updated", async ({ page }) => {
    await openDemo(page);
    const dialog = page.getByRole("dialog", { name: "A demo sheet" });
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/\?sheet=demo$/);
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="demo"]' });
  });

  test("slide straight into place when they open, without jumping", async ({ page }) => {
    await page.goto(PAGE);
    // Click and watch every frame of the slide from inside the page, so no frame is missed.
    const frames = await page.evaluate(async () => {
      const button = [...document.querySelectorAll("button")].find((b) => b.textContent === "Open a sheet")!;
      button.click();
      const seen: { scrollTop: number; top: number }[] = [];
      for (let i = 0; i < 45; i++) {
        await new Promise(requestAnimationFrame);
        const dialog = document.querySelector<HTMLElement>('dialog[data-sheet="demo"]');
        const surface = dialog?.querySelector(":scope > div:nth-child(2)");
        if (dialog && surface) {
          seen.push({ scrollTop: dialog.scrollTop, top: surface.getBoundingClientRect().top });
        }
      }
      return seen;
    });
    expect(frames.length).toBeGreaterThan(10);
    // The browser focuses the grabber while the sheet is still below the screen; that must not scroll it.
    expect(frames.every((frame) => frame.scrollTop === 0)).toBe(true);
    // It only ever moves up, and never past where it ends.
    const end = frames.at(-1)!.top;
    frames.forEach((frame, i) => {
      expect(frame.top).toBeGreaterThanOrEqual(end - 1);
      if (i > 0) expect(frame.top).toBeLessThanOrEqual(frames[i - 1].top + 1);
    });
  });

  test("have the sheet glass, blurred", async ({ page }) => {
    await openDemo(page);
    const filter = await sheet(page, "demo")
      .locator("> div")
      .nth(1)
      .evaluate((el) => getComputedStyle(el).backdropFilter);
    expect(filter).toBe("blur(30px) saturate(1.8)");
  });

  test("keep the page behind out of reach while open", async ({ page }) => {
    await openDemo(page);
    await page.getByRole("button", { name: "Open a sheet", includeHidden: true }).focus();
    expect(await sheet(page, "demo").evaluate((el) => el.contains(document.activeElement))).toBe(true);
  });

  test("close with Escape, and give focus back to the button that opened them", async ({ page }) => {
    await openDemo(page, "keyboard");
    await page.keyboard.press("Escape");
    await expectClosed(page, "demo");
    await expect(page).toHaveURL(new RegExp(`${PAGE}$`));
    await expect(page.getByRole("button", { name: "Open a sheet" })).toBeFocused();
  });

  test("close with a tap on the backdrop", async ({ page }) => {
    await openDemo(page);
    // Above a phone sheet, or left of a desktop panel.
    await page.mouse.click(isDesktop(page) ? 60 : 20, isDesktop(page) ? 450 : 12);
    await expectClosed(page, "demo");
  });

  test("close with the close button on desktop only", async ({ page }) => {
    await openDemo(page);
    // The grabber first, then the desktop close button. Only one of them shows at a time.
    const closeButtons = sheet(page, "demo").locator('button[aria-label="Close"]');
    if (isDesktop(page)) {
      await expect(closeButtons.first()).toBeHidden(); // the grabber
      await closeButtons.last().click();
      await expectClosed(page, "demo");
    } else {
      await expect(closeButtons.last()).toBeHidden();
      await expect(closeButtons.first()).toBeVisible(); // the grabber
    }
  });

  test("close with a swipe down on the grabber, and snap back after a short one", async ({ page }) => {
    test.skip(isDesktop(page), "Desktop panels have no grabber.");
    await openDemo(page);

    await dragGrabber(page, "demo", 40);
    await page.waitForTimeout(600);
    await expect(sheet(page, "demo")).toHaveAttribute("data-state", "open");
    // Back where it was, once it has settled.
    await expect
      .poll(() =>
        sheet(page, "demo")
          .locator("> div")
          .nth(1)
          .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42),
      )
      .toBeCloseTo(0, 1);

    await dragGrabber(page, "demo", 400);
    await expectClosed(page, "demo");
    await expect(page).toHaveURL(new RegExp(`${PAGE}$`));
  });

  test("close with a finger swipe in the content once it is at the top", async ({ page, browserName }) => {
    test.skip(isDesktop(page) || browserName !== "chromium", "Touch events are sent through Chromium.");
    await openDemo(page);
    const box = (await sheet(page, "demo").getByText("What you type stays here").boundingBox())!;
    const x = box.x + 20;
    const y = box.y + box.height / 2;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", ty?: number) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: ty === undefined ? [] : [{ x, y: ty }],
      });
    await touch("touchStart", y);
    for (let step = 1; step <= 12; step++) await touch("touchMove", y + step * 30);
    await touch("touchEnd");
    await expectClosed(page, "demo");
  });

  test("stack: closing the top sheet goes back to the one below, as it was", async ({ page }) => {
    await openDemo(page, "keyboard");
    await sheet(page, "demo").getByRole("textbox", { name: "Your name" }).fill("Andrei");
    await sheet(page, "demo").getByRole("button", { name: "Open another sheet" }).focus();
    await page.keyboard.press("Enter");
    await expectOpen(page, "demo-child");
    await expect(page).toHaveURL(/\?sheet=demo&sheet=demo-child:7$/);
    await expect(page.getByRole("dialog", { name: "A sheet on top" })).toContainText("with 7 in the URL");

    await page.keyboard.press("Escape");
    await expectClosed(page, "demo-child");
    await expect(sheet(page, "demo")).toHaveAttribute("data-state", "open");
    await expect(sheet(page, "demo").getByRole("textbox", { name: "Your name" })).toHaveValue("Andrei");
    await expect(sheet(page, "demo").getByRole("button", { name: "Open another sheet" })).toBeFocused();
  });

  test("the back button closes the top sheet", async ({ page }) => {
    await openDemo(page);
    await sheet(page, "demo").getByRole("button", { name: "Open another sheet" }).click();
    await expectOpen(page, "demo-child");

    await page.goBack();
    await expectClosed(page, "demo-child");
    await expect(sheet(page, "demo")).toHaveAttribute("data-state", "open");
    await page.goBack();
    await expectClosed(page, "demo");
    await expect(page).toHaveURL(new RegExp(`${PAGE}$`));
  });

  test("closing from the page does not leave a history entry that reopens the sheet", async ({ page }) => {
    await page.goto("about:blank");
    await openDemo(page);
    await page.keyboard.press("Escape");
    await expectClosed(page, "demo");
    // Back now leaves the page, with no sheet on the way.
    await page.goBack();
    await expect(page).toHaveURL("about:blank");
  });

  test("a link opens the sheets in it, and a reload keeps them open", async ({ page }) => {
    await page.goto(`${PAGE}?sheet=demo&sheet=demo-child:7`);
    await expectOpen(page, "demo-child");
    await expect(sheet(page, "demo")).toHaveAttribute("data-covered", "true");

    await page.reload();
    await expectOpen(page, "demo-child");

    // These came with the page, so closing them replaces the URL instead of leaving the site.
    await page.keyboard.press("Escape");
    await expectClosed(page, "demo-child");
    await expect(page).toHaveURL(/\?sheet=demo$/);
    await page.keyboard.press("Escape");
    await expectClosed(page, "demo");
    await expect(page).toHaveURL(new RegExp(`${PAGE}$`));
  });

  test("a link can stack the sheets in any order, and the last one is the one in use", async ({ page }) => {
    await page.goto(`${PAGE}?sheet=demo-child:7&sheet=demo`);
    await expectOpen(page, "demo");
    await expect(sheet(page, "demo-child")).toHaveAttribute("data-covered", "true");
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.closest("dialog")?.dataset.sheet))
      .toBe("demo");
    await page.keyboard.press("Escape");
    await expectClosed(page, "demo");
    await expectOpen(page, "demo-child");
  });

  test("on desktop, open as a side panel or a centred dialog", async ({ page }) => {
    test.skip(!isDesktop(page), "Desktop only.");
    await openDemo(page);
    const panel = (await sheet(page, "demo").locator("> div").nth(1).boundingBox())!;
    expect(panel.width).toBe(440);
    expect(Math.round(panel.x + panel.width)).toBe(1440 - 8);
    expect(panel.height).toBe(900 - 16);
    await page.keyboard.press("Escape");
    await expectClosed(page, "demo");

    await page.getByRole("button", { name: "Open a dialog" }).click();
    await expectOpen(page, "dialog-demo");
    const dialog = (await sheet(page, "dialog-demo").locator("> div").nth(1).boundingBox())!;
    expect(dialog.width).toBe(480);
    expect(Math.abs(dialog.x + dialog.width / 2 - 720)).toBeLessThan(2);
    expect(Math.abs(dialog.y + dialog.height / 2 - 450)).toBeLessThan(2);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="dialog-demo"]' });
  });

  test("fade instead of sliding when the user asks for less motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openDemo(page);
    const style = await sheet(page, "demo")
      .locator("> div")
      .nth(1)
      .evaluate((el) => {
        const s = getComputedStyle(el);
        return { transform: s.transform, property: s.transitionProperty, duration: s.transitionDuration };
      });
    expect(style.transform).toBe("none");
    expect(style.property).toBe("opacity");
    expect(style.duration).toBe("0.2s");
  });
});
