import AxeBuilder from "@axe-core/playwright";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

const PAGE = "/gallery/controls";

test.describe("form controls page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.getByRole("heading", { level: 1, name: "Form controls" })).toBeVisible();
  });

  test("fits the screen, with every control at least 44 px", async ({ page }) => {
    await expectLayoutOk(page);

    // The checkbox and radio inputs cover their rows invisibly, so the layout check skips them: the row
    // is the target, and it must be big enough.
    for (const row of await page
      .locator("label:has(> input[type=checkbox]), label:has(> input[type=radio])")
      .all()) {
      const box = (await row.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    }
  });

  test("passes axe", async ({ page }) => {
    const results = await new AxeBuilder({ page }).include("main").analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });

  test("shows each control next to the kit's screenshot", async ({ page }) => {
    for (const id of [
      "buttons",
      "row-buttons",
      "chips",
      "segmented",
      "switches",
      "radios",
      "days",
      "time-tiles",
      "text-input",
      "text-area",
    ]) {
      const kit = page.locator(`section[data-control="${id}"] figure img`).first();
      // The images load lazily, once they come near the screen.
      await kit.scrollIntoViewIfNeeded();
      await expect(kit, id).toBeVisible();
      await expect
        .poll(() => kit.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), {
          message: id,
        })
        .toBe(true);
    }
  });

  test("the segmented control works with the keyboard", async ({ page }) => {
    const level = page.getByRole("radiogroup", { name: "Level", exact: true });
    await level.getByRole("radio", { name: "Intermediate" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(level.getByRole("radio", { name: "Advanced" })).toHaveAttribute("aria-checked", "true");
    await expect(level.getByRole("radio", { name: "Advanced" })).toBeFocused();
    await page.keyboard.press("Home");
    await expect(level.getByRole("radio", { name: "Beginner" })).toHaveAttribute("aria-checked", "true");

    // One Tab stop for the whole group: Tab leaves it.
    await page.keyboard.press("Tab");
    expect(await level.evaluate((group) => group.contains(document.activeElement))).toBe(false);
  });

  test("four levels fit in the segmented control, each name on one line", async ({ page }, testInfo) => {
    const levels = page.getByRole("radiogroup", { name: "Four levels" });
    await levels.scrollIntoViewIfNeeded();
    const names = ["Beginner", "Intermediate", "Advanced", "Elite"];
    await expect(levels.getByRole("radio")).toHaveText(names);

    const track = (await levels.boundingBox())!;
    const page_ = page.viewportSize()!;
    expect(track.x).toBeGreaterThanOrEqual(0);
    expect(track.x + track.width).toBeLessThanOrEqual(page_.width);
    for (const name of names) {
      const radio = levels.getByRole("radio", { name, exact: true });
      const box = (await radio.boundingBox())!;
      // Each is big enough to tap and stays inside the track.
      expect(box.height, name).toBeGreaterThanOrEqual(44);
      expect(box.x, name).toBeGreaterThanOrEqual(track.x);
      expect(box.x + box.width, name).toBeLessThanOrEqual(track.x + track.width + 0.5);
      // At 200% text zoom a long name may take two lines; otherwise none is broken.
      if (testInfo.project.name === "text-zoom-200") continue;
      const lines = await radio.locator("span").evaluate((segment) => {
        const range = document.createRange();
        range.selectNodeContents(segment);
        return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
      });
      expect(lines, name).toBe(1);
    }

    await levels.getByRole("radio", { name: "Elite" }).click();
    await expect(levels.getByRole("radio", { name: "Elite" })).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("ArrowRight");
    await expect(levels.getByRole("radio", { name: "Beginner" })).toHaveAttribute("aria-checked", "true");
  });

  test("switches, chips and tiles toggle with the keyboard and announce their state", async ({ page }) => {
    const perDay = page.getByRole("switch", { name: "Different times per day" });
    await expect(perDay).toHaveAttribute("aria-checked", "false");
    await perDay.focus();
    await page.keyboard.press("Space");
    await expect(perDay).toHaveAttribute("aria-checked", "true");

    const football = page.getByRole("button", { name: "Football", exact: true });
    await football.focus();
    await page.keyboard.press("Enter");
    await expect(football).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "Tennis", exact: true })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    const morning = page.getByRole("button", { name: /^Morning/ });
    await morning.focus();
    await page.keyboard.press("Space");
    await expect(morning).toHaveAttribute("aria-pressed", "true");
  });

  test("checkbox and radio rows work with the keyboard", async ({ page }) => {
    const forward = page.getByRole("checkbox", { name: /^Forward/ });
    await expect(forward).not.toBeChecked();
    await forward.focus();
    await page.keyboard.press("Space");
    await expect(forward).toBeChecked();

    const spot = page.getByRole("group", { name: "Pick your spot" });
    await spot.getByRole("radio", { name: /^Goalkeeper/ }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(spot.getByRole("radio", { name: /^Defender/ })).toBeChecked();
  });

  test("rows toggle when tapped anywhere", async ({ page }) => {
    const positions = page.getByRole("switch", { name: "Play with positions" });
    await expect(positions).toHaveAttribute("aria-checked", "true");
    await page.getByText("Players pick a spot, like goalkeeper").click();
    await expect(positions).toHaveAttribute("aria-checked", "false");

    await page
      .getByRole("group", { name: "Pick your spot" })
      .locator("label", { hasText: "Midfielder" })
      .click();
    await expect(page.getByRole("radio", { name: /^Midfielder/ })).toBeChecked();
  });

  test("shows the seven days from today in Bucharest", async ({ page }) => {
    const today = await page.evaluate(() =>
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/Bucharest",
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(new Date()),
    );
    const days = page.getByRole("group", { name: "Days you can play" }).getByRole("button");
    await expect(days).toHaveCount(7);
    await expect(days.first()).toHaveAccessibleName(today);
  });

  test("shows a focus ring on the visible shape", async ({ page }) => {
    const chip = page.getByRole("button", { name: "Football", exact: true });
    await chip.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    const outline = await chip
      .locator("span")
      .evaluate((el) => `${getComputedStyle(el).outlineStyle} ${getComputedStyle(el).outlineWidth}`);
    expect(outline).toBe("solid 2px");
  });

  test("the switch knob does not move when the user asks for less motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const knob = page.getByRole("switch", { name: "Different times per day" }).locator("span span");
    const duration = await knob.evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(parseFloat(duration)).toBeLessThan(0.001);
  });
});
