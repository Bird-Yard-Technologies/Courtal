import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import { setUpProfile } from "./profile-fixtures";
import { setUpNotifications } from "./push-fixtures";

/*
 * The notification list (COURTAL-198), from the bell on Home (decision D29, Q4). The tests play the backend:
 * two pages of notifications, and the read ones stay read. The time is Thursday 10 December 2026, 15:00 in Cluj.
 */

const LIST = 'dialog[data-sheet="notification-list"]';
const GAME_ID = "9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c";
const GROUP_ID = "2b4d6f8a-0c1e-4a3b-9d5f-7e9a1c3b5d7f";

type Item = {
  id: string;
  type: string;
  text: string;
  gameId: string | null;
  chatId: string | null;
  groupId: string | null;
  courtBookingId: string | null;
  count: number;
  read: boolean;
  createdAt: string;
  updatedAt: string;
};

const item = (
  n: number,
  type: string,
  text: string,
  updatedAt: string,
  changes: Partial<Item> = {},
): Item => ({
  id: `4e5f6a7b-8c9d-4e0f-a1b2-${String(n).padStart(12, "0")}`,
  type,
  text,
  gameId: GAME_ID,
  chatId: null,
  groupId: null,
  courtBookingId: null,
  count: 1,
  read: true,
  createdAt: updatedAt,
  updatedAt,
  ...changes,
});

const ITEMS = [
  item(1, "join_request", "2 people asked to join Football 6v6", "2026-12-10T11:40:00Z", {
    read: false,
    count: 2,
  }),
  item(2, "chat_message", "3 new messages in Football 6v6", "2026-12-10T09:05:00Z", {
    read: false,
    chatId: "7a1e0c52-3b9d-4f6a-8e21-5c4d3b2a1f90",
  }),
  item(3, "group_invitation", "Mara added you to Volei de marți", "2026-12-09T18:00:00Z", {
    gameId: null,
    groupId: GROUP_ID,
  }),
  item(4, "removed_from_game", "You are no longer in Tennis doubles", "2026-12-08T18:00:00Z", {
    gameId: null,
  }),
];
const OLDER = [item(5, "request_accepted", "Mara accepted you in Tennis doubles", "2026-12-05T18:02:00Z")];

type Server = { items: Item[]; older: Item[]; read: unknown[]; fail: boolean };

async function setUp(page: Page, baseURL: string | undefined, changes: Partial<Server> = {}) {
  const server: Server = { items: ITEMS, older: OLDER, read: [], fail: false, ...changes };
  await setUpProfile(page, baseURL);
  await page.route(
    (url) => url.pathname === "/api/v1/chats",
    (route) => route.fulfill({ json: { items: [], nextCursor: null, unreadCount: 0 } }),
  );
  await page.route(
    (url) => url.pathname === "/api/v1/me/notifications",
    (route) => {
      if (server.fail) return route.fulfill({ status: 500, json: { status: 500 } });
      const second = new URL(route.request().url()).searchParams.has("cursor");
      return route.fulfill({
        json: {
          items: second ? server.older : server.items,
          nextCursor: !second && server.older.length ? "older" : null,
          unreadCount: [...server.items, ...server.older].filter((one) => !one.read).length,
        },
      });
    },
  );
  // A whole game from the mock server, in place of the Profile fixture's short one.
  await page.route("**/api/v1/games/*/detail", (route) => route.continue());
  await page.route("**/api/v1/me/notifications/read", (route) => {
    server.read.push(route.request().postDataJSON());
    server.items = server.items.map((one) => ({ ...one, read: true }));
    return route.fulfill({ status: 204 });
  });
  return server;
}

const bell = (page: Page) => page.getByRole("button", { name: /^Notifications(, \d+ unread)?$/ });
const list = (page: Page) => page.locator(LIST);
const rows = (page: Page) => list(page).getByRole("list", { name: "Notifications" }).getByRole("listitem");

async function openList(page: Page) {
  await bell(page).click();
  await expect(list(page)).toHaveAttribute("data-state", "open");
  await page.waitForFunction(
    (s) =>
      document
        .querySelector(s)
        ?.getAnimations({ subtree: true })
        .every((animation) => animation.playState === "finished") ?? false,
    LIST,
  );
}

test.describe("Notification list", () => {
  test("counts what is new on the bell, lists the latest first and marks them read", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    await page.goto("/");
    await expect(bell(page)).toHaveAccessibleName("Notifications, 2 unread");
    await expect(bell(page)).toHaveText("2");
    await expectLayoutOk(page);

    await openList(page);
    await expect(page).toHaveURL(/\?sheet=notification-list$/);
    await expect(rows(page)).toHaveText([
      "2 people asked to join Football 6v613:40New",
      "3 new messages in Football 6v611:05New",
      "Mara added you to Volei de marțiWed 9 Dec",
      "You are no longer in Tennis doublesTue 8 Dec",
    ]);
    // Opening the list reads them: the badge goes, and the rows still show what was new.
    await expect.poll(() => server.read).toEqual([{}]);
    await expect(rows(page).first()).toContainText("New");
    // Nothing to open for a game you were removed from.
    await expect(rows(page).nth(3).getByRole("button")).toHaveCount(0);
    await expectLayoutOk(page, { within: LIST });
    const results = await new AxeBuilder({ page }).include(LIST).analyze();
    expect(results.violations).toEqual([]);

    await list(page).getByRole("button", { name: "Show more" }).click();
    await expect(rows(page)).toHaveCount(5);
    await expect(rows(page).last()).toContainText("Mara accepted you in Tennis doubles");
    await expect(list(page).getByRole("button", { name: "Show more" })).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(list(page)).toHaveCount(0);
    await expect(bell(page)).toHaveAccessibleName("Notifications");
    await openList(page);
    await expect(rows(page).first()).not.toContainText("New");
  });

  test("opens the game, its chat or the group, and comes back to the list", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await page.goto("/");
    await openList(page);
    for (const [row, sheet] of [
      ["2 people asked to join", `game:${GAME_ID}`],
      ["3 new messages", `chat:${GAME_ID}`],
      ["Mara added you", `group:${GROUP_ID}`],
    ]) {
      await list(page)
        .getByRole("button", { name: new RegExp(`^${row}`) })
        .press("Enter");
      const opened = page.locator(`dialog[data-sheet="${sheet.split(":")[0]}"]`);
      await expect(opened).toHaveAttribute("data-state", "open");
      expect(decodeURIComponent(page.url())).toContain(sheet);
      await page.keyboard.press("Escape");
      await expect(opened).toHaveCount(0);
      await expect(list(page)).toHaveAttribute("data-state", "open");
    }
  });

  test("says when there are none, and offers the notification settings", async ({ page, baseURL }) => {
    await setUp(page, baseURL, { items: [], older: [] });
    await setUpNotifications(page);
    await page.goto("/");
    await expect(bell(page)).toHaveAccessibleName("Notifications");
    await expect(bell(page)).toHaveText("");
    await openList(page);
    await expect(
      list(page).getByText("No notifications yet. They show up here when something changes in your games."),
    ).toBeVisible();
    await expectLayoutOk(page, { within: LIST });
    await list(page).getByRole("button", { name: "Notification settings" }).click();
    await expect(page.locator('dialog[data-sheet="notifications"]')).toHaveAttribute("data-state", "open");
  });

  test("says when they could not be loaded, and tries again", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL, { fail: true });
    await page.goto("/");
    await openList(page);
    await expect(list(page).getByText("Your notifications could not be loaded.")).toBeVisible();
    expect(server.read).toEqual([]);
    await expectLayoutOk(page, { within: LIST });

    server.fail = false;
    await list(page).getByRole("button", { name: "Try again" }).click();
    await expect(rows(page)).toHaveCount(4);
    await expect.poll(() => server.read).toEqual([{}]);
  });

  test.describe("in a Romanian browser", () => {
    test.use({ locale: "ro-RO" });
    test("names the bell and the list in Romanian", async ({ page, baseURL }) => {
      await setUp(page, baseURL);
      await page.goto("/");
      const button = page.getByRole("button", { name: "Notificări, 2 necitite" });
      await button.click();
      await expect(list(page).getByRole("heading", { name: "Notificări" })).toBeVisible();
      await expect(list(page).getByText("Nouă").first()).toBeAttached();
    });
  });
});
