import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import { ORGANISED_ID, profileLoaded, setUpProfile } from "./profile-fixtures";
import {
  fakePush,
  PUBLIC_KEY,
  pushSeen,
  setUpNotifications,
  SUBSCRIPTION,
  tapNotification,
  type FakePush,
} from "./push-fixtures";

/*
 * The notification settings and push (COURTAL-80), opened from the Profile tab of the kit's sample profile.
 * The browser's push and the backend are stand-ins (push-fixtures.ts). The question asked after creating a
 * game is tested in organise.spec.ts, and the one after asking to join in game-sheet.spec.ts.
 */

const sheet = (page: Page) => page.locator('dialog[data-sheet="notifications"]');
const toast = (page: Page) => page.getByRole("status");
const device = (page: Page) => sheet(page).getByRole("region", { name: "On this device" });
const pushSwitch = (page: Page) => device(page).getByRole("switch", { name: "Push notifications" });
const byPush = (page: Page) => sheet(page).getByRole("region", { name: "By push" });
const byEmail = (page: Page) => sheet(page).getByRole("region", { name: "By email" });

/** Every type the backend lists, in the settings' order (COURTAL-176). */
const TYPES = [
  "Someone asks to join your game",
  "Your request is accepted",
  "Your request is declined",
  "Someone joins your game from the link",
  "A player leaves your game",
  "Someone adds you to their game",
  "You are removed from a game",
  "A game you are in changes",
  "A game you are in is cancelled",
  "A reminder before each game",
  "A reminder to confirm your spot",
  "The next game of a repeating game is added",
  "Someone asks to join your group",
  "You are invited to a group",
  "Your request to join a group is accepted",
  "Sign-up opens for your group's game",
  "A reminder to sign up before the list closes",
  "The list for your group's game is decided",
  "A free spot is offered to you",
  "Someone took a spot you were offered",
  "Not enough players when the list is decided",
  "A game fits your Find a match request",
  "You are asked to pay your share",
  "A reminder to pay your share",
  "New chat messages",
];

/** The types COURTAL-176 adds to the settings, by their label and their type. */
const NEW_TYPES = [
  ["Someone joins your game from the link", "player_joined"],
  ["A player leaves your game", "player_left"],
  ["Someone adds you to their game", "added_to_game"],
  ["You are removed from a game", "removed_from_game"],
  ["A reminder before each game", "game_reminder"],
  ["A reminder to confirm your spot", "confirm_reminder"],
  ["The next game of a repeating game is added", "next_occurrence"],
  ["A game fits your Find a match request", "match_found"],
  ["You are asked to pay your share", "payment_request"],
  ["A reminder to pay your share", "payment_reminder"],
] as const;

async function setUp(
  page: Page,
  baseURL: string | undefined,
  push: FakePush = {},
  server: Parameters<typeof setUpNotifications>[1] = {},
) {
  await fakePush(page, push);
  const profile = await setUpProfile(page, baseURL);
  const notifications = await setUpNotifications(page, server);
  return { profile, notifications };
}

/** Opens Profile and taps Notifications. */
async function openSettings(page: Page) {
  await page.goto("/profile");
  await profileLoaded(page);
  await page.getByRole("region", { name: "Settings" }).getByRole("button", { name: "Notifications" }).click();
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
  await expect(page).toHaveURL(/\?sheet=notifications$/);
}

test.describe("Notification settings", () => {
  test("lists each kind of notification, by push and by email, as the backend has them", async ({
    page,
    baseURL,
  }) => {
    // Three checks for each of 25 kinds.
    test.setTimeout(90_000);
    await setUp(page, baseURL);
    await openSettings(page);
    await expect(sheet(page).getByRole("heading", { name: "Notifications" })).toBeVisible();
    await expect(pushSwitch(page)).toHaveAttribute("aria-checked", "false");

    await expect(byPush(page).getByRole("switch")).toHaveCount(TYPES.length);
    for (const [index, name] of TYPES.entries()) {
      await expect(byPush(page).getByRole("switch").nth(index)).toHaveAccessibleName(name);
      await expect(byPush(page).getByRole("switch", { name })).toHaveAttribute("aria-checked", "true");
      // A new account gets every email but the chat's.
      await expect(byEmail(page).getByRole("switch", { name })).toHaveAttribute(
        "aria-checked",
        name === "New chat messages" ? "false" : "true",
      );
    }

    await page.waitForTimeout(500);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="notifications"]' });
    const results = await new AxeBuilder({ page }).include('dialog[data-sheet="notifications"]').analyze();
    expect(results.violations).toEqual([]);
  });

  test("turns each new kind off and on again, by push and by email (COURTAL-176)", async ({
    page,
    baseURL,
  }) => {
    // Three switches for each of nine kinds, each saved before the next.
    test.setTimeout(120_000);
    const { notifications } = await setUp(page, baseURL);
    await openSettings(page);
    for (const [name, type] of NEW_TYPES) {
      const push = byPush(page).getByRole("switch", { name });
      await push.click();
      await expect(push).toHaveAttribute("aria-checked", "false");
      await push.click();
      await expect(push).toHaveAttribute("aria-checked", "true");
      const email = byEmail(page).getByRole("switch", { name });
      await email.click();
      await expect(email).toHaveAttribute("aria-checked", "false");
      await expect
        .poll(() => notifications.writes.at(-1)?.body)
        .toEqual({ items: [{ type, email: false, push: true }] });
    }
    expect(notifications.writes).toHaveLength(NEW_TYPES.length * 3);
  });

  test("turns one kind off for one channel and saves only that", async ({ page, baseURL }) => {
    const { notifications } = await setUp(page, baseURL);
    await openSettings(page);
    await byEmail(page).getByRole("switch", { name: "Your request is declined" }).click();
    await expect(byEmail(page).getByRole("switch", { name: "Your request is declined" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await byPush(page).getByRole("switch", { name: "New chat messages" }).click();
    await expect.poll(() => notifications.writes.length).toBe(2);
    expect(notifications.writes).toEqual([
      {
        method: "PATCH",
        path: "/api/v1/me/notification-settings",
        body: { items: [{ type: "request_declined", email: false, push: true }] },
      },
      {
        method: "PATCH",
        path: "/api/v1/me/notification-settings",
        body: { items: [{ type: "chat_message", email: false, push: false }] },
      },
    ]);

    // Still off after loading the page again.
    await page.reload();
    await expect(byPush(page).getByRole("switch", { name: "New chat messages" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await expect(byPush(page).getByRole("switch", { name: "Your request is declined" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  test("puts a switch back and says so when saving fails", async ({ page, baseURL }) => {
    const { notifications } = await setUp(page, baseURL);
    await openSettings(page);
    notifications.failWrites = true;
    const row = byPush(page).getByRole("switch", { name: "Someone asks to join your game" });
    await row.click();
    await expect(toast(page)).toHaveText("Your settings could not be saved. Try again.");
    await expect(row).toHaveAttribute("aria-checked", "true");
  });

  test("says when the settings cannot be loaded, and tries again", async ({ page, baseURL }) => {
    const { notifications } = await setUp(page, baseURL);
    notifications.failLoad = true;
    await openSettings(page);
    await expect(sheet(page).getByText("Your settings could not be loaded.")).toBeVisible();
    await expect(sheet(page).getByRole("switch")).toHaveCount(0);
    notifications.failLoad = false;
    await sheet(page).getByRole("button", { name: "Try again" }).click();
    await expect(byPush(page).getByRole("switch")).toHaveCount(TYPES.length);
  });

  test("turns push on in this browser: asks the browser, then tells the backend", async ({
    page,
    baseURL,
  }) => {
    const { notifications } = await setUp(page, baseURL);
    await openSettings(page);
    // Opening the settings asks the browser nothing.
    expect((await pushSeen(page)).asked).toBe(0);
    expect((await pushSeen(page)).registered).toEqual([]);

    await pushSwitch(page).click();
    await expect(toast(page)).toHaveText("Notifications are on");
    await expect(pushSwitch(page)).toHaveAttribute("aria-checked", "true");
    const seen = await pushSeen(page);
    expect(seen.asked).toBe(1);
    expect(seen.registered).toEqual(["/sw.js"]);
    // The server's key, as bytes.
    expect(PUBLIC_KEY).toBe("AQID");
    expect(seen.key).toEqual([1, 2, 3]);
    expect(notifications.writes).toEqual([
      { method: "POST", path: "/api/v1/me/push-subscriptions", body: SUBSCRIPTION },
    ]);

    // Still on after loading the page again, without asking the browser again.
    await page.reload();
    await expect(pushSwitch(page)).toHaveAttribute("aria-checked", "true");
    expect((await pushSeen(page)).asked).toBe(1);
  });

  test("turns push off in this browser and tells the backend which browser", async ({ page, baseURL }) => {
    const { notifications } = await setUp(
      page,
      baseURL,
      { permission: "granted", subscribed: true },
      { subscriptions: [SUBSCRIPTION.endpoint] },
    );
    await openSettings(page);
    await expect(pushSwitch(page)).toHaveAttribute("aria-checked", "true");
    await pushSwitch(page).click();
    await expect(toast(page)).toHaveText("Notifications are off on this device");
    await expect(pushSwitch(page)).toHaveAttribute("aria-checked", "false");
    expect((await pushSeen(page)).subscribed).toBe(false);
    // The app told the backend about this browser when it opened, then took it away.
    expect(notifications.writes.map((write) => `${write.method} ${write.path}`)).toEqual([
      "POST /api/v1/me/push-subscriptions",
      `DELETE /api/v1/me/push-subscriptions?endpoint=${encodeURIComponent(SUBSCRIPTION.endpoint)}`,
    ]);
    expect(notifications.subscriptions).toEqual([]);
    // The kinds stay as they were: they also count for your other devices.
    await expect(byPush(page).getByRole("switch", { name: "New chat messages" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  test("says how to unblock when the browser blocks notifications, with no switch", async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL, { permission: "denied" });
    await openSettings(page);
    await expect(
      device(page).getByText(
        "Notifications are blocked for Courtal in this browser. Allow them in the browser's settings for this site, then come back here.",
      ),
    ).toBeVisible();
    await expect(device(page).getByRole("switch")).toHaveCount(0);
    await expect(byEmail(page).getByRole("switch")).toHaveCount(TYPES.length);
    await page.waitForTimeout(500);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="notifications"]' });
  });

  test("shows the blocked line when the person says no to the browser's question", async ({
    page,
    baseURL,
  }) => {
    const { notifications } = await setUp(page, baseURL, { answer: "denied" });
    await openSettings(page);
    await pushSwitch(page).click();
    await expect(device(page).getByText(/^Notifications are blocked for Courtal/)).toBeVisible();
    await expect(device(page).getByRole("switch")).toHaveCount(0);
    expect(notifications.writes).toEqual([]);
  });

  test("leaves push off when the backend does not take the sign-up", async ({ page, baseURL }) => {
    const { notifications } = await setUp(page, baseURL);
    await openSettings(page);
    notifications.failWrites = true;
    await pushSwitch(page).click();
    await expect(toast(page)).toHaveText("That did not work. Try again.");
    await expect(pushSwitch(page)).toHaveAttribute("aria-checked", "false");
    expect((await pushSeen(page)).subscribed).toBe(false);
  });

  test("on an iPhone in a browser tab, shows how to add Courtal to the Home Screen instead of a switch", async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL, { browser: "iphone" });
    await openSettings(page);
    await expect(
      device(page).getByText(
        "On an iPhone, push works once Courtal is on your Home Screen. Tap Share, then Add to Home Screen, and open Courtal from there.",
      ),
    ).toBeVisible();
    await expect(device(page).getByRole("switch")).toHaveCount(0);
    // Email still works there.
    await expect(byEmail(page).getByRole("switch")).toHaveCount(TYPES.length);
    await page.waitForTimeout(500);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="notifications"]' });
  });

  test("says so when the browser or the server cannot do push", async ({ page, baseURL }) => {
    await setUp(page, baseURL, { browser: "none" });
    await openSettings(page);
    await expect(device(page).getByText("This browser cannot show push notifications.")).toBeVisible();
    await expect(device(page).getByRole("switch")).toHaveCount(0);
  });

  test("says so when the server sends no push", async ({ page, baseURL }) => {
    await setUp(page, baseURL, {}, { publicKey: null });
    await openSettings(page);
    await expect(device(page).getByText("Push notifications are not available right now.")).toBeVisible();
    await expect(device(page).getByRole("switch")).toHaveCount(0);
  });

  test("works with the keyboard and closes back to the Notifications row", async ({ page, baseURL }) => {
    const { notifications } = await setUp(page, baseURL);
    await page.goto("/profile");
    await profileLoaded(page);
    const row = page.getByRole("region", { name: "Settings" }).getByRole("button", { name: "Notifications" });
    await row.focus();
    await page.keyboard.press("Enter");
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
    const first = byPush(page).getByRole("switch", { name: "Someone asks to join your game" });
    await first.focus();
    await page.keyboard.press("Space");
    await expect(first).toHaveAttribute("aria-checked", "false");
    await expect.poll(() => notifications.writes.length).toBe(1);
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
    await expect(row).toBeFocused();
  });

  test("stops this browser's push when you sign out", async ({ page, baseURL }) => {
    const { profile, notifications } = await setUp(
      page,
      baseURL,
      { permission: "granted", subscribed: true },
      { subscriptions: [SUBSCRIPTION.endpoint] },
    );
    await page.goto("/profile");
    await profileLoaded(page);
    await page.getByRole("region", { name: "Settings" }).getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/welcome$/);
    expect(notifications.subscriptions).toEqual([]);
    expect(notifications.writes.at(-1)?.method).toBe("DELETE");
    expect(profile.writes).toEqual([{ method: "POST", path: "/api/v1/auth/sign-out", body: null }]);
  });

  test.describe("in a Romanian browser", () => {
    test.use({ locale: "ro-RO" });

    test("shows the settings in Romanian", async ({ page, baseURL }) => {
      await fakePush(page, { permission: "denied" });
      await setUpProfile(page, baseURL, { language: "ro" });
      await setUpNotifications(page);
      await page.goto("/profile?sheet=notifications");
      await expect(sheet(page).getByRole("heading", { name: "Notificări" })).toBeVisible();
      await expect(sheet(page).getByText(/^Notificările sunt blocate pentru Courtal/)).toBeVisible();
      await expect(
        sheet(page)
          .getByRole("region", { name: "Prin email" })
          .getByRole("switch", { name: "Cineva cere să intre în meciul tău" }),
      ).toHaveAttribute("aria-checked", "true");
    });
  });
});

test.describe("A tap on a push notification", () => {
  test("opens the game on top of the page that is open", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await page.goto("/profile");
    await profileLoaded(page);
    await tapNotification(page, `game:${ORGANISED_ID}`);
    await expect(page).toHaveURL(new RegExp(`/profile\\?sheet=game:${ORGANISED_ID}$`));
    await expect(page.locator('dialog[data-sheet="game"]')).toHaveAttribute("data-state", "open");
    // A second tap on the same notification does not stack the sheet twice.
    await tapNotification(page, `game:${ORGANISED_ID}`);
    await expect(page).toHaveURL(new RegExp(`/profile\\?sheet=game:${ORGANISED_ID}$`));
  });

  test("opens the chat for a chat message, and nothing for a message it does not know", async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL);
    await page.goto("/profile");
    await profileLoaded(page);
    await tapNotification(page, "welcome");
    await tapNotification(page, "game:https://example.com");
    await expect(page).toHaveURL(/\/profile$/);
    await tapNotification(page, `chat:${ORGANISED_ID}`);
    await expect(page).toHaveURL(new RegExp(`/profile\\?sheet=chat:${ORGANISED_ID}$`));
  });
});

test.describe("What the browser needs for push", () => {
  test("serves the service worker and the web app manifest with its icons", async ({ request }) => {
    const worker = await request.get("/sw.js");
    expect(worker.status()).toBe(200);
    expect(worker.headers()["content-type"]).toMatch(/javascript/);
    const script = await worker.text();
    expect(script).toContain("notificationclick");
    // The icons a notification shows are in the script, with the addresses the build gave them.
    const shown = [...script.matchAll(/(?:icon|badge): "([^"]+\.png)"/g)].map((match) => match[1]);
    expect(shown).toHaveLength(2);

    const manifest = await request.get("/manifest.webmanifest");
    expect(manifest.status()).toBe(200);
    const data = (await manifest.json()) as { display: string; icons: { src: string }[] };
    // An iPhone only gives push to a site that opens on its own from the Home Screen.
    expect(data.display).toBe("standalone");
    expect(data.icons).toHaveLength(3);
    for (const icon of [...data.icons.map((one) => one.src), ...shown]) {
      const response = await request.get(icon);
      expect(response.status(), icon).toBe(200);
      expect(response.headers()["content-type"]).toBe("image/png");
    }
  });

  test("the real service worker shows a push with its text and tag", async ({
    page,
    context,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "Only Chromium lets a test hand a push to its service worker.");
    await page.goto("/welcome");
    const scope = await page.evaluate(async () => {
      await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      return (await navigator.serviceWorker.ready).scope;
    });
    expect(new URL(scope).pathname).toBe("/");

    // The test browser never allows notifications, so the test keeps what the worker asks it to show.
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    expect(new URL(worker.url()).pathname).toBe("/sw.js");
    type Shown = {
      title: string;
      body?: string;
      tag?: string;
      icon?: string;
      badge?: string;
      data?: unknown;
    };
    await worker.evaluate(() => {
      const scope = self as unknown as { shown: Shown[]; registration: ServiceWorkerRegistration };
      scope.shown = [];
      scope.registration.showNotification = async (title: string, options?: NotificationOptions) => {
        scope.shown.push({ title, ...options });
      };
    });
    const shown = () => worker.evaluate(() => (self as unknown as { shown: Shown[] }).shown);

    // The browser's own way to hand a push to a service worker, as its developer tools do.
    const devtools = await context.newCDPSession(page);
    const registered = new Promise<string>((resolve) => {
      devtools.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
        const mine = registrations.find((one) => one.scopeURL === scope);
        if (mine) resolve(mine.registrationId);
      });
    });
    await devtools.send("ServiceWorker.enable");
    const push = async (message: object) =>
      devtools.send("ServiceWorker.deliverPushMessage", {
        origin: new URL(scope).origin,
        registrationId: await registered,
        data: JSON.stringify(message),
      });
    const message = {
      notificationId: "4e5f6a7b-8c9d-4e0f-a1b2-c3d4e5f6a7b8",
      type: "join_request",
      text: "Mara asked to join Football 6v6",
      count: 1,
      gameId: ORGANISED_ID,
      chatId: null,
      url: "https://courtal.ro/g/7KQ2",
      tag: "notification-4e5f6a7b",
    };

    await push(message);
    await expect.poll(shown).toHaveLength(1);
    const [first] = await shown();
    expect(first).toMatchObject({
      title: "Courtal",
      body: "Mara asked to join Football 6v6",
      tag: "notification-4e5f6a7b",
      data: { sheet: `game:${ORGANISED_ID}`, url: "https://courtal.ro/g/7KQ2" },
    });
    // Its icons are served.
    for (const icon of [first.icon, first.badge]) {
      expect((await page.request.get(icon!)).status(), icon).toBe(200);
    }

    // A grouped notification's update carries the same tag, which is what makes the browser replace it.
    await push({ ...message, text: "2 people asked to join Football 6v6", count: 2 });
    await expect.poll(shown).toHaveLength(2);
    expect((await shown())[1]).toMatchObject({
      body: "2 people asked to join Football 6v6",
      tag: "notification-4e5f6a7b",
    });

    // A chat message's notification is about the chat.
    await push({ ...message, type: "chat_message", text: "Vlad: see you at 19:00", tag: "chat" });
    await expect.poll(shown).toHaveLength(3);
    expect((await shown())[2].data).toEqual({
      sheet: `chat:${ORGANISED_ID}`,
      url: "https://courtal.ro/g/7KQ2",
    });
  });

  test("links the manifest and the Home Screen icon from every page", async ({ page }) => {
    await page.goto("/welcome");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", /manifest\.webmanifest/);
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", /apple-icon/);
  });
});
