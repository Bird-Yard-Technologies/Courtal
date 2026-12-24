import AxeBuilder from "@axe-core/playwright";
import type { FileChooser, Locator, Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { tabTo } from "./keyboard";
import { expectLayoutOk } from "./layout";
import { png } from "./photo-fixtures";
import { ME, profileLoaded, setUpProfile } from "./profile-fixtures";

/*
 * Profile photos (COURTAL-206): adding, changing and removing yours, and the initial where there is no photo.
 * The tests play the backend, which gives each photo an address of its own (decision D29, Q3).
 */

const SHEET = 'dialog[data-sheet="profile-photo"]';
const address = (v: number) => `/api/v1/players/${ME.id}/photo?v=${v}`;
const MAX = 5 * 1024 * 1024;

type Server = { sent: { bytes: number; text: string }[]; removed: number; refuse?: number };

async function setUp(page: Page, baseURL: string | undefined): Promise<Server> {
  const profile = await setUpProfile(page, baseURL);
  const server: Server = { sent: [], removed: 0 };
  const save = (avatarUrl: string | null) => {
    profile.me = { ...profile.me, avatarUrl: avatarUrl as null };
  };
  await page.route("**/api/v1/me/photo", (route: Route) => {
    if (server.refuse) return route.fulfill({ status: server.refuse, json: { status: server.refuse } });
    if (route.request().method() === "DELETE") {
      server.removed += 1;
      save(null);
      return route.fulfill({ status: 204 });
    }
    const body = route.request().postDataBuffer() ?? Buffer.alloc(0);
    server.sent.push({ bytes: body.length, text: body.subarray(0, 400).toString("latin1") });
    save(address(server.sent.length));
    return route.fulfill({ json: profile.me });
  });
  await page.route("**/api/v1/players/*/photo?*", (route: Route) =>
    route.fulfill({ contentType: "image/png", body: png(40, 60, [17, 120, 213]) }),
  );
  await page.goto("/profile");
  await profileLoaded(page);
  return server;
}

/** Whether the photo in an avatar has loaded. */
const loaded = (avatar: Locator) =>
  avatar.locator("img").evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0);
const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });

async function openSheet(page: Page, name: string) {
  await page.getByRole("button", { name, exact: true }).click();
  const sheet = page.locator(SHEET);
  await expect(sheet).toHaveAttribute("data-state", "open");
  await page.waitForFunction(
    (s) =>
      document
        .querySelector(s)
        ?.getAnimations({ subtree: true })
        .every((animation) => animation.playState === "finished") ?? false,
    SHEET,
  );
  return sheet;
}

/** Chooses a file as a person does, through the browser's own picker. */
async function choose(page: Page, button: Locator, file: { name: string; mimeType: string; buffer: Buffer }) {
  const picker = page.waitForEvent("filechooser");
  await button.click();
  await (await picker).setFiles(file);
}

const PHOTO = { name: "at home.png", mimeType: "image/png", buffer: png(60, 40, [200, 80, 40]) };

test.describe("Your photo", () => {
  test("is added, changed and removed from Profile", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    const add = page.getByRole("button", { name: "Add a photo", exact: true });
    await expect(add).toHaveText("I");
    await expect(add.locator("img")).toHaveCount(0);

    const sheet = await openSheet(page, "Add a photo");
    await expect(sheet).toContainText(
      "People in your games see it, and organisers when you ask to join. Everyone else sees your initial.",
    );
    await expect(sheet.getByRole("button", { name: "Remove photo" })).toHaveCount(0);
    await expectLayoutOk(page, { within: SHEET });
    const results = await new AxeBuilder({ page }).include(SHEET).analyze();
    expect(results.violations).toEqual([]);

    await choose(page, sheet.getByRole("button", { name: "Choose a photo" }), PHOTO);
    await expect(toast(page, "Photo saved")).toBeVisible();
    await expect(sheet).toHaveCount(0);
    const change = page.getByRole("button", { name: "Change photo", exact: true });
    await expect(change.locator("img")).toHaveAttribute("src", address(1));
    await expect.poll(() => loaded(change)).toBe(true);
    // The file's own name stays on the device.
    expect(server.sent[0].text).toContain('name="photo"; filename="photo.png"');
    expect(server.sent[0].text).not.toContain("at home");

    const again = await openSheet(page, "Change photo");
    await expectLayoutOk(page, { within: SHEET });
    await choose(page, again.getByRole("button", { name: "Change photo" }), PHOTO);
    await expect(change.locator("img")).toHaveAttribute("src", address(2));

    // Home's profile button shows it too.
    await page.goto("/");
    const home = page.getByRole("button", { name: "Profile", exact: true });
    await expect.poll(() => loaded(home)).toBe(true);
    await page.goto("/profile");
    await profileLoaded(page);

    const last = await openSheet(page, "Change photo");
    await last.getByRole("button", { name: "Remove photo" }).press("Enter");
    await expect(toast(page, "Photo removed")).toBeVisible();
    await expect(add.locator("img")).toHaveCount(0);
    expect(server.removed).toBe(1);
  });

  test("works with the keyboard alone (COURTAL-105)", async ({ page, baseURL }) => {
    // Listening for the browser's file picker from the start: Playwright turns its interception on in the
    // background, and a key press, unlike a click, does not wait for anything, so on a busy machine Enter
    // could open the real picker before the interception was on.
    const picker = new Promise<FileChooser>((resolve) => page.once("filechooser", resolve));
    const server = await setUp(page, baseURL);
    await page.getByRole("button", { name: "Add a photo", exact: true }).focus();
    await page.keyboard.press("Enter");
    const sheet = page.locator(SHEET);
    await expect(sheet).toHaveAttribute("data-state", "open");
    // Once the sheet has slid in: it moves focus inside itself when it is open.
    await page.waitForFunction(
      (s) =>
        document
          .querySelector(s)
          ?.getAnimations({ subtree: true })
          .every((animation) => animation.playState === "finished") ?? false,
      SHEET,
    );
    const button = sheet.getByRole("button", { name: "Choose a photo" });
    await expect(button).toBeEnabled();
    await tabTo(page, button);
    await expect(button).toBeFocused();
    await page.keyboard.press("Enter");
    await (await picker).setFiles(PHOTO);
    await expect(toast(page, "Photo saved")).toBeVisible();
    await expect(sheet).toHaveCount(0);
    expect(server.sent).toHaveLength(1);
    // Focus goes back to the photo, which now offers to change it.
    await expect(page.getByRole("button", { name: "Change photo", exact: true })).toBeFocused();
  });

  test("is made smaller in the browser when it is over 5 MB", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    const big = png(2000, 1500);
    expect(big.length).toBeGreaterThan(MAX);
    const sheet = await openSheet(page, "Add a photo");
    await choose(page, sheet.getByRole("button", { name: "Choose a photo" }), { ...PHOTO, buffer: big });
    await expect(toast(page, "Photo saved")).toBeVisible();
    expect(server.sent[0].bytes).toBeLessThan(MAX);
    expect(server.sent[0].text).toContain('filename="photo.jpg"');
  });

  test("says when a file cannot be used, or the photo could not be saved", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    const sheet = await openSheet(page, "Add a photo");
    const button = sheet.getByRole("button", { name: "Choose a photo" });
    await choose(page, button, { name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") });
    await expect(toast(page, "This file cannot be used. Choose a JPEG or PNG photo.")).toBeVisible();
    expect(server.sent).toEqual([]);

    server.refuse = 429;
    await choose(page, button, PHOTO);
    await expect(toast(page, "You changed your photo many times. Try again in an hour.")).toBeVisible();
    await expect(sheet).toHaveAttribute("data-state", "open");
    server.refuse = undefined;
    await choose(page, button, PHOTO);
    await expect(toast(page, "Photo saved")).toBeVisible();
  });
});
