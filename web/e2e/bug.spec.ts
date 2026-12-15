import fs from "node:fs";

import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * The bug report (COURTAL-98). The tests play the backend for `POST /api/v1/bug-reports`, and read each
 * report in the page before it is sent: the form's fields, and the screenshot's type, size and first
 * bytes. The game sheet comes from the mock server's examples.
 */

const GAME_ID = "9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c";
const SHEET = 'dialog[data-sheet="bug"]';
const GAME = 'dialog[data-sheet="game"]';

type SentImage = { name: string; type: string; size: number; start: number[]; width: number; height: number };
type SentReport = { contentType: string | null; screenshot?: SentImage; base64?: string } & Record<
  string,
  unknown
>;

/** Answers the reports, and keeps what each one carried. `status` can be changed to refuse them. */
async function setUp(page: Page, options: { status?: number } = {}) {
  const backend = { status: options.status ?? 201, calls: 0 };
  await page.addInitScript(() => {
    const kept: Record<string, unknown>[] = [];
    (window as unknown as { bugReports: unknown[] }).bugReports = kept;
    const original = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      if (input instanceof Request && input.method === "POST" && input.url.endsWith("/api/v1/bug-reports")) {
        const form = await input.clone().formData();
        const report: Record<string, unknown> = { contentType: input.headers.get("content-type") };
        for (const [name, value] of form.entries()) {
          if (typeof value === "string") {
            report[name] = value;
            continue;
          }
          const bytes = new Uint8Array(await value.arrayBuffer());
          const picture = await createImageBitmap(value).catch(() => null);
          let binary = "";
          for (let i = 0; i < bytes.length; i += 8192) {
            binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
          }
          report[name] = {
            name: value.name,
            type: value.type,
            size: value.size,
            start: Array.from(bytes.slice(0, 4)),
            width: picture?.width ?? 0,
            height: picture?.height ?? 0,
          };
          report.base64 = btoa(binary);
        }
        kept.push(report);
      }
      return original(input, init);
    };
  });
  await page.route(
    (url) => url.pathname === "/api/v1/bug-reports",
    (route) => {
      backend.calls += 1;
      if (backend.status === 201) {
        return route.fulfill({
          status: 201,
          json: { id: "0a2c4e6a-8c0e-4a2c-8e4a-6c8e0a2c4e6a", createdAt: "2026-12-10T09:15:00Z" },
        });
      }
      return route.fulfill({
        status: backend.status,
        contentType: "application/problem+json",
        json: { type: "about:blank", title: "Refused", status: backend.status },
      });
    },
  );
  return backend;
}

const sent = (page: Page) =>
  page.evaluate(() => (window as unknown as { bugReports: SentReport[] }).bugReports) as Promise<
    SentReport[]
  >;

const pill = (page: Page) => page.getByRole("button", { name: "Something not working?" });
const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });
const chip = (page: Page, name: string) => page.locator(SHEET).getByRole("button", { name, exact: true });
const what = (page: Page) => page.locator(SHEET).getByRole("textbox", { name: "What happened?" });
const send = (page: Page) => page.locator(SHEET).getByRole("button", { name: "Send report" });

/**
 * Waits for the form to stop sliding in: a forced tap, as on the greyed-out button, does not wait for it.
 * The button at the bottom is the last part to arrive.
 */
async function settled(page: Page, button = send(page)) {
  await expect(button).toBeInViewport({ ratio: 1 });
  await page.waitForFunction(
    (selector) =>
      document
        .querySelector(selector)
        ?.getAnimations({ subtree: true })
        .every((animation) => animation.playState === "finished") ?? false,
    SHEET,
  );
}

async function open(page: Page, url: string) {
  await page.goto(url);
  await page.locator("html[data-hydrated]").waitFor();
  await pill(page).click();
  await expect(page.locator(SHEET)).toBeVisible();
  await settled(page);
}

/** Saves the screenshot a report carried, when a folder is given, to look at it. */
function keep(report: SentReport, name: string) {
  if (process.env.SHOTS && report.base64) {
    fs.writeFileSync(`${process.env.SHOTS}/${name}.jpg`, Buffer.from(report.base64, "base64"));
  }
}

test.describe("The bug report", () => {
  test("has its pill on every tab", async ({ page }) => {
    await setUp(page);
    for (const path of ["/courts", "/games", "/profile", "/"]) {
      await page.goto(path);
      await expect(pill(page)).toBeVisible();
    }
    // Home's lists have arrived, so nothing moves while the layout is checked.
    await page.waitForLoadState("networkidle");
    await expectLayoutOk(page);
  });

  test("starts on the screen you were on, and sends what you wrote with a screenshot", async ({
    page,
  }, info) => {
    const backend = await setUp(page);
    await open(page, "/");

    await expect(page.locator(SHEET).getByRole("heading", { name: "Something not working?" })).toBeVisible();
    await expect(chip(page, "Home")).toHaveAttribute("aria-pressed", "true");
    await expect(chip(page, "Games")).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator(SHEET).getByRole("radio", { name: "Annoying" })).toBeChecked();
    await expect(page.locator(SHEET).getByRole("switch", { name: "Add a screenshot" })).toBeChecked();
    await expect(
      page.locator(SHEET).getByText("Your device, browser and app version are added automatically."),
    ).toBeVisible();
    await expectLayoutOk(page, { within: SHEET });
    const results = await new AxeBuilder({ page }).include(SHEET).analyze();
    expect(results.violations).toEqual([]);

    await what(page).fill("  I tapped Find a match and nothing happened  ");
    await send(page).click();
    await expect(toast(page, "Thanks. Report sent.")).toBeVisible();
    await expect(page.locator(SHEET)).toBeHidden();
    await expect(page).not.toHaveURL(/sheet=/);

    expect(backend.calls).toBe(1);
    const [report] = await sent(page);
    expect(report.contentType).toMatch(/^multipart\/form-data; boundary=/);
    expect(report.area).toBe("home");
    expect(report.text).toBe("I tapped Find a match and nothing happened");
    expect(report.severity).toBe("annoying");
    expect(report.screen).toBe("/");
    expect(report.appVersion).toMatch(/^\d+\.\d+\.\d+/);
    expect(String(report.browser)).toMatch(/^(Chrome|Safari) \d+/);
    expect(String(report.os)).not.toBe("");

    // A JPEG of what was on the screen, at most twice its size.
    const viewport = page.viewportSize()!;
    const scale = await page.evaluate(() => Math.min(window.devicePixelRatio, 2));
    expect(report.screenshot?.name).toBe("screenshot.jpg");
    expect(report.screenshot?.type).toBe("image/jpeg");
    expect(report.screenshot?.start.slice(0, 3)).toEqual([0xff, 0xd8, 0xff]);
    expect(report.screenshot?.width).toBe(Math.round(viewport.width * scale));
    expect(report.screenshot?.size).toBeGreaterThan(5000);
    expect(report.screenshot?.size).toBeLessThan(5 * 1024 * 1024);
    keep(report, `${info.project.name}-home`);
  });

  test("sent from the game sheet, it says Games and lands back on the game sheet", async ({ page }, info) => {
    await setUp(page);
    await page.goto(`/games?sheet=game:${GAME_ID}`);
    await expect(page.locator(GAME).getByRole("heading", { name: "Football 6v6" })).toBeVisible();

    // The pill sits above the open sheet.
    await pill(page).click();
    await expect(page.locator(SHEET)).toBeVisible();
    await expect(chip(page, "Games")).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(new RegExp(`sheet=game:${GAME_ID}&sheet=bug$`));

    await what(page).fill("Accept does nothing");
    await page.locator(SHEET).getByRole("radio", { name: "Blocks me" }).click();
    await send(page).click();
    await expect(toast(page, "Thanks. Report sent.")).toBeVisible();

    await expect(page.locator(SHEET)).toBeHidden();
    await expect(page.locator(GAME).getByRole("heading", { name: "Football 6v6" })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`sheet=game:${GAME_ID}$`));

    const [report] = await sent(page);
    expect(report.area).toBe("games");
    expect(report.severity).toBe("blocks");
    expect(report.screen).toBe("/games?sheet=game");
    expect(report.screenshot?.type).toBe("image/jpeg");
    keep(report, `${info.project.name}-game`);
  });

  test("closing the form uncovers the sheet under it, and the pill does nothing above its own form", async ({
    page,
  }) => {
    await setUp(page);
    await page.goto(`/games?sheet=game:${GAME_ID}`);
    await expect(page.locator(GAME).getByRole("heading", { name: "Football 6v6" })).toBeVisible();
    await pill(page).click();
    await expect(page.locator(SHEET)).toBeVisible();

    await pill(page).click();
    await expect(page).toHaveURL(new RegExp(`sheet=game:${GAME_ID}&sheet=bug$`));

    await page.keyboard.press("Escape");
    await expect(page.locator(SHEET)).toBeHidden();
    await expect(page.locator(GAME).getByRole("heading", { name: "Football 6v6" })).toBeVisible();
  });

  test("asks for what happened first", async ({ page }) => {
    const backend = await setUp(page);
    await open(page, "/courts");
    await expect(chip(page, "Courts")).toHaveAttribute("aria-pressed", "true");

    await what(page).fill("   ");
    // Greyed out, and said to be unavailable, until there is text; a tap still says what is missing.
    await expect(send(page)).toHaveAttribute("aria-disabled", "true");
    await send(page).click({ force: true });
    await expect(toast(page, "Tell us what happened first")).toBeVisible();
    await expect(what(page)).toBeFocused();
    await expect(what(page)).toHaveAttribute("aria-invalid", "true");
    // The line on the field says it too, for after the toast has gone.
    await expect(page.locator(`${SHEET} p`, { hasText: "Tell us what happened first" })).toBeVisible();
    await expectLayoutOk(page, { within: SHEET });
    expect(backend.calls).toBe(0);
    await expect(page.locator(SHEET)).toBeVisible();

    // The mark goes once there is text.
    await what(page).fill("The map is empty");
    await expect(what(page)).not.toHaveAttribute("aria-invalid", "true");
    await expect(send(page)).not.toHaveAttribute("aria-disabled", "true");
    await send(page).click();
    await expect(toast(page, "Thanks. Report sent.")).toBeVisible();
    expect((await sent(page))[0].area).toBe("courts");
  });

  test("sends the area and how much it gets in the way as chosen, without a screenshot when it is off", async ({
    page,
  }) => {
    await setUp(page);
    await open(page, "/profile");
    await expect(chip(page, "Profile")).toHaveAttribute("aria-pressed", "true");

    await chip(page, "Something else").click();
    await expect(chip(page, "Profile")).toHaveAttribute("aria-pressed", "false");
    await page.locator(SHEET).getByRole("radio", { name: "Small thing" }).click();
    await page.locator(SHEET).getByRole("switch", { name: "Add a screenshot" }).click();
    await what(page).fill("A typo");
    await send(page).click();
    await expect(toast(page, "Thanks. Report sent.")).toBeVisible();

    const [report] = await sent(page);
    expect(report.area).toBe("other");
    expect(report.severity).toBe("small");
    expect(report.screen).toBe("/profile");
    expect(report.screenshot).toBeUndefined();
  });

  test("starts empty each time", async ({ page }) => {
    await setUp(page);
    await open(page, "/");
    await what(page).fill("Half a thought");
    await chip(page, "Chat").click();
    await page.keyboard.press("Escape");
    await expect(page.locator(SHEET)).toBeHidden();

    await pill(page).click();
    await expect(page.locator(SHEET)).toBeVisible();
    await expect(what(page)).toHaveValue("");
    await expect(chip(page, "Home")).toHaveAttribute("aria-pressed", "true");
  });

  test("works with the keyboard", async ({ page }) => {
    await setUp(page);
    await page.goto("/games");
    await page.locator("html[data-hydrated]").waitFor();
    await pill(page).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(SHEET)).toBeVisible();

    for (let i = 0; i < 20 && !(await what(page).evaluate((el) => el === document.activeElement)); i++) {
      await page.keyboard.press("Tab");
    }
    await expect(what(page)).toBeFocused();
    await page.keyboard.type("Typed with the keyboard");
    // How much it gets in the way: the arrow keys change it.
    await page.keyboard.press("Tab");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(SHEET).getByRole("radio", { name: "Blocks me" })).toBeChecked();
    for (let i = 0; i < 10 && !(await send(page).evaluate((el) => el === document.activeElement)); i++) {
      await page.keyboard.press("Tab");
    }
    await page.keyboard.press("Enter");
    await expect(toast(page, "Thanks. Report sent.")).toBeVisible();

    const [report] = await sent(page);
    expect(report.area).toBe("games");
    expect(report.severity).toBe("blocks");
    expect(report.text).toBe("Typed with the keyboard");
  });

  test("keeps the form when the report cannot be sent", async ({ page }) => {
    const backend = await setUp(page, { status: 500 });
    await open(page, "/");
    await what(page).fill("Nothing loads");
    await send(page).click();
    await expect(toast(page, "The report could not be sent. Try again.")).toBeVisible();
    await expect(page.locator(SHEET)).toBeVisible();
    await expect(what(page)).toHaveValue("Nothing loads");

    backend.status = 429;
    await send(page).click();
    await expect(toast(page, "You sent many reports in the last hour. Try again later.")).toBeVisible();
    await expect(page.locator(SHEET)).toBeVisible();

    backend.status = 201;
    await send(page).click();
    await expect(toast(page, "Thanks. Report sent.")).toBeVisible();
    await expect(page.locator(SHEET)).toBeHidden();
  });

  test("offers to choose an image when the screenshot cannot be taken", async ({ page }) => {
    await setUp(page);
    // A browser that cannot turn the drawing into an image.
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.toBlob = function toBlob(callback: BlobCallback) {
        callback(null);
      };
    });
    await open(page, "/");
    await expect(
      page.locator(SHEET).getByText("The screenshot could not be taken. You can choose an image instead."),
    ).toBeVisible();
    await expectLayoutOk(page, { within: SHEET });
    const results = await new AxeBuilder({ page }).include(SHEET).analyze();
    expect(results.violations).toEqual([]);

    // Not an image the backend takes.
    const input = page.locator(`${SHEET} input[type="file"]`);
    await input.setInputFiles({ name: "notes.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") });
    await expect(toast(page, "Choose a PNG, JPEG or WebP image of 5 MB at most.")).toBeVisible();

    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    await input.setInputFiles({ name: "My screen.png", mimeType: "image/png", buffer: png });
    await expect(page.locator(SHEET).getByText("My screen.png goes with your report.")).toBeVisible();
    await expect(page.locator(SHEET).getByRole("button", { name: "Choose another" })).toBeVisible();
    await expectLayoutOk(page, { within: SHEET });

    await what(page).fill("The screen is blank");
    await send(page).click();
    await expect(toast(page, "Thanks. Report sent.")).toBeVisible();
    const [report] = await sent(page);
    // Under a name of ours: the file's own name is not sent.
    expect(report.screenshot?.name).toBe("screenshot.png");
    expect(report.screenshot?.type).toBe("image/png");
    expect(report.screenshot?.size).toBe(png.length);
  });

  test("sends the report without a screenshot when none could be taken and none was chosen", async ({
    page,
  }) => {
    await setUp(page);
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.toBlob = function toBlob(callback: BlobCallback) {
        callback(null);
      };
    });
    await open(page, "/");
    await what(page).fill("Still worth telling");
    await send(page).click();
    await expect(toast(page, "Thanks. Report sent.")).toBeVisible();
    const [report] = await sent(page);
    expect(report.text).toBe("Still worth telling");
    expect(report.screenshot).toBeUndefined();
  });

  test.describe("in a Romanian browser", () => {
    test.use({ locale: "ro-RO" });

    test("asks in Romanian", async ({ page }) => {
      await setUp(page);
      await page.goto("/");
      await page.locator("html[data-hydrated]").waitFor();
      await page.getByRole("button", { name: "Ceva nu merge?" }).click();
      const sheet = page.locator(SHEET);
      await expect(sheet.getByRole("heading", { name: "Ceva nu merge?" })).toBeVisible();
      await settled(page, sheet.getByRole("button", { name: "Trimite raportul" }));
      await expect(sheet.getByRole("button", { name: "Acasă", exact: true })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(sheet.getByRole("radio", { name: "Enervant" })).toBeChecked();
      await expect(sheet.getByRole("switch", { name: "Adaugă o captură de ecran" })).toBeChecked();
      await expectLayoutOk(page, { within: SHEET });

      await sheet.getByRole("button", { name: "Trimite raportul" }).click({ force: true });
      await expect(toast(page, "Spune-ne mai întâi ce s-a întâmplat")).toBeVisible();
      await sheet.getByRole("textbox", { name: "Ce s-a întâmplat?" }).fill("Nu se încarcă nimic");
      await sheet.getByRole("button", { name: "Trimite raportul" }).click();
      await expect(toast(page, "Mulțumim. Raport trimis.")).toBeVisible();
      await expect(sheet).toBeHidden();
    });
  });
});

test.describe("Signed out", () => {
  test.use({ signedIn: false });

  test("Welcome has no bug report pill", async ({ page }) => {
    await page.goto("/welcome");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(pill(page)).toHaveCount(0);
  });
});
