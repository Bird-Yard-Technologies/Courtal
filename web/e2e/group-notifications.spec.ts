import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import { ORGANISED_ID, profileLoaded, setUpProfile } from "./profile-fixtures";
import { fakePush, setUpNotifications, tapNotification } from "./push-fixtures";

/*
 * The group notifications (COURTAL-177): each has a switch by push and by email, and a tap opens the right
 * sheet. The service worker turns a push into the sheet to open (service-worker.test.ts); here a tap is what
 * it sends to the open page (push-fixtures.ts). The backend is played with page.route.
 */

const GROUP_ID = "6b1f0c2e-8a4d-4f3b-9c7e-2d5a8b1c4e6f";
const ME_ID = "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63";

/** The group types, by their label and their type. */
const GROUP_TYPES = [
  ["Someone asks to join your group", "group_join_request"],
  ["You are invited to a group", "group_invitation"],
  ["Your request to join a group is accepted", "group_request_accepted"],
  ["Sign-up opens for your group's game", "sign_up_open"],
  ["A reminder to sign up before the list closes", "sign_up_reminder"],
  ["The list for your group's game is decided", "sign_up_result"],
  ["A free spot is offered to you", "spot_offer"],
  ["Someone took a spot you were offered", "spot_filled"],
  ["Not enough players when the list is decided", "not_enough_players"],
] as const;

const settings = (page: Page) => page.locator('dialog[data-sheet="notifications"]');
const byPush = (page: Page) => settings(page).getByRole("region", { name: "By push" });
const byEmail = (page: Page) => settings(page).getByRole("region", { name: "By email" });
const groupSheet = (page: Page) => page.locator('dialog[data-sheet="group"]');
const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });

type Role = "organiser" | "member" | "invited";

/** The group as each role sees it, and what the invitation's answer did. */
async function routeGroup(page: Page, role: Role) {
  const server = { role, answers: [] as string[] };
  await page.route(`**/api/v1/groups/${GROUP_ID}`, (route: Route) =>
    route.fulfill({
      json: {
        id: GROUP_ID,
        name: "Volei de joi",
        sportId: "volleyball",
        cityId: "cluj",
        organiserFirstName: server.role === "organiser" ? "Iarina" : "Mircea",
        memberCount: 3,
        myRole: server.role,
        linkJoin: "approval",
        signUp: {
          rule: "first_come",
          lastAfterLateCancel: false,
          opensAt: { daysBefore: 2, time: "18:00" },
          closesAt: { daysBefore: 1, time: "20:00" },
          lateAfter: { daysBefore: 1, time: "22:00" },
          waveMinutes: 60,
          lastWave: "nobody",
        },
        code: server.role === "organiser" ? "VJ7K2Q" : null,
        inviteLink: server.role === "organiser" ? "https://courtal.app/j/VJ7K2Q" : null,
        waitingRequests: server.role === "organiser" ? 1 : 0,
        nextGame: null,
        createdAt: "2026-12-01T10:00:00Z",
      },
    }),
  );
  await page.route(`**/api/v1/groups/${GROUP_ID}/members`, (route: Route) => {
    if (server.role === "invited") {
      return route.fulfill({ status: 404, contentType: "application/problem+json", body: "{}" });
    }
    const me = {
      memberId: "00000001-3333-4333-8333-333333333333",
      userId: ME_ID,
      firstName: "Iarina",
      initial: "I",
      level: 3.6,
      organiser: server.role === "organiser",
      subgroup: null,
      joinedAt: "2026-12-01T10:00:00Z",
    };
    const mircea = {
      memberId: "00000002-3333-4333-8333-333333333333",
      userId: "00000002-4444-4444-8444-444444444444",
      firstName: "Mircea",
      initial: "M",
      level: 4.2,
      organiser: server.role !== "organiser",
      subgroup: null,
      joinedAt: "2026-12-01T10:00:00Z",
    };
    return route.fulfill({
      json: {
        members: server.role === "organiser" ? [me, mircea] : [mircea, me],
        requests:
          server.role === "organiser"
            ? [
                {
                  memberId: "00000005-3333-4333-8333-333333333333",
                  userId: "00000005-4444-4444-8444-444444444444",
                  firstName: "Sorin",
                  initial: "S",
                  level: 3.1,
                  requestedAt: "2026-12-09T10:00:00Z",
                },
              ]
            : null,
      },
    });
  });
  await page.route(`**/api/v1/groups/${GROUP_ID}/invitation/*`, (route: Route) => {
    const answer = new URL(route.request().url()).pathname.split("/").pop()!;
    server.answers.push(answer);
    if (answer === "accept") server.role = "member";
    return route.fulfill({ json: {} });
  });
  return server;
}

async function openProfile(page: Page, baseURL: string | undefined) {
  await fakePush(page, {});
  await setUpProfile(page, baseURL);
  return setUpNotifications(page);
}

test.describe("Group notifications in the settings", () => {
  test("lists each group kind and turns it off and on again, by push and by email", async ({
    page,
    baseURL,
  }) => {
    // Three switches for each of nine kinds, each saved before the next.
    test.setTimeout(120_000);
    const notifications = await openProfile(page, baseURL);
    await page.goto("/profile");
    await profileLoaded(page);
    await page
      .getByRole("region", { name: "Settings" })
      .getByRole("button", { name: "Notifications" })
      .click();
    await expect(settings(page)).toHaveAttribute("data-state", "open");

    for (const [name, type] of GROUP_TYPES) {
      const push = byPush(page).getByRole("switch", { name });
      await expect(push).toHaveAttribute("aria-checked", "true");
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
    expect(notifications.writes).toHaveLength(GROUP_TYPES.length * 3);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="notifications"]' });
  });
});

test.describe("A tap on a group notification", () => {
  test("someone asks to join: opens the group sheet at Want to join", async ({ page, baseURL }) => {
    await openProfile(page, baseURL);
    await routeGroup(page, "organiser");
    await page.goto("/profile");
    await profileLoaded(page);
    await tapNotification(page, `group:${GROUP_ID}`);
    await expect(page).toHaveURL(new RegExp(`/profile\\?sheet=group:${GROUP_ID}$`));
    await expect(groupSheet(page)).toHaveAttribute("data-state", "open");
    const requests = groupSheet(page).getByRole("list", { name: "Want to join" });
    await expect(requests.getByRole("button", { name: "Accept Sorin" })).toBeVisible();
  });

  test("an invitation: opens the group sheet with Accept and Decline, and accepts", async ({
    page,
    baseURL,
  }) => {
    await openProfile(page, baseURL);
    const server = await routeGroup(page, "invited");
    await page.goto("/profile");
    await profileLoaded(page);
    await tapNotification(page, `group:${GROUP_ID}`);
    await expect(groupSheet(page)).toHaveAttribute("data-state", "open");
    await expect(groupSheet(page).getByText("Mircea added you to this group. Join it?")).toBeVisible();
    await expect(groupSheet(page).getByText("Members", { exact: true })).toHaveCount(0);
    await expect(groupSheet(page).getByRole("button", { name: "Decline" })).toBeVisible();
    await expectLayoutOk(page, { within: 'dialog[data-sheet="group"]' });

    await groupSheet(page).getByRole("button", { name: "Accept" }).click();
    await expect(toast(page, "You're in the group.")).toBeVisible();
    await expect(groupSheet(page).getByRole("list", { name: "Members" })).toBeVisible();
    expect(server.answers).toEqual(["accept"]);
  });

  test("an invitation: declines and closes the sheet", async ({ page, baseURL }) => {
    await openProfile(page, baseURL);
    const server = await routeGroup(page, "invited");
    await page.goto("/profile");
    await profileLoaded(page);
    await tapNotification(page, `group:${GROUP_ID}`);
    await groupSheet(page).getByRole("button", { name: "Decline" }).click();
    await expect(toast(page, "Invitation declined.")).toBeVisible();
    await expect(page).toHaveURL(/\/profile$/);
    expect(server.answers).toEqual(["decline"]);
  });

  test("a request accepted: opens the group sheet as a member", async ({ page, baseURL }) => {
    await openProfile(page, baseURL);
    await routeGroup(page, "member");
    await page.goto("/profile");
    await profileLoaded(page);
    await tapNotification(page, `group:${GROUP_ID}`);
    await expect(groupSheet(page)).toHaveAttribute("data-state", "open");
    await expect(groupSheet(page).getByRole("list", { name: "Members" })).toContainText("Mircea");
    await expect(groupSheet(page).getByRole("button", { name: "Leave group" })).toBeVisible();
  });

  test("a spot someone took: opens the game sheet", async ({ page, baseURL }) => {
    await openProfile(page, baseURL);
    await page.goto("/profile");
    await profileLoaded(page);
    await tapNotification(page, `game:${ORGANISED_ID}`);
    await expect(page.locator('dialog[data-sheet="game"]')).toHaveAttribute("data-state", "open");
  });

  test("opens nothing for a group that is not an id", async ({ page, baseURL }) => {
    await openProfile(page, baseURL);
    await page.goto("/profile");
    await profileLoaded(page);
    await tapNotification(page, "group:https://example.com");
    await expect(page).toHaveURL(/\/profile$/);
  });

  test("the group's address opens the Games tab with the group sheet", async ({ page, baseURL }) => {
    await openProfile(page, baseURL);
    await routeGroup(page, "member");
    await page.goto(`/groups/${GROUP_ID}`);
    await expect(page).toHaveURL(new RegExp(`/games\\?sheet=group:${GROUP_ID}$`));
    await expect(groupSheet(page)).toHaveAttribute("data-state", "open");
  });
});

test.describe("Group notifications in Romanian", () => {
  test.use({ locale: "ro-RO" });

  test("labels the group kinds in Romanian", async ({ page, baseURL }) => {
    await fakePush(page, {});
    await setUpProfile(page, baseURL, { language: "ro" });
    await setUpNotifications(page);
    await page.goto("/profile?sheet=notifications");
    await expect(
      settings(page)
        .getByRole("region", { name: "Prin email" })
        .getByRole("switch", { name: "Ți se oferă un loc liber" }),
    ).toHaveAttribute("aria-checked", "true");
    await expectLayoutOk(page, { within: 'dialog[data-sheet="notifications"]' });
  });
});
