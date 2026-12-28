import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * Joining a group through its link, courtal.app/j/{code} (COURTAL-160, F1 and D2). The page is rendered on
 * the server, which reads the link from the mock server as a signed-out visitor (its example: Radu's
 * "Volei miercuri"); the tests answer the browser's own calls (the signed-in read, joining, the invitation)
 * with page.route.
 */

const GROUP_ID = "4a6c8e0a-2c4e-4a6c-8e0a-2c4e6a8c0e2a";

type Server = {
  myStatus: null | "organiser" | "member" | "requested" | "invited" | "declined";
  linkJoin: "approval" | "instant";
  joins: number;
  answers: string[];
  joinStatus: number;
};

const invite = (server: Server) => ({
  code: "V6MR",
  groupId: GROUP_ID,
  name: "Volei miercuri",
  sportId: "volleyball",
  cityId: "cluj",
  organiserFirstName: "Radu",
  linkJoin: server.linkJoin,
  myStatus: server.myStatus,
});

async function setUp(page: Page, changes: Partial<Server> = {}): Promise<Server> {
  const server: Server = {
    myStatus: null,
    linkJoin: "approval",
    joins: 0,
    answers: [],
    joinStatus: 200,
    ...changes,
  };
  await page.route("**/api/v1/auth/csrf", (route: Route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/public/group-invites/*", (route: Route) =>
    route.fulfill({ json: invite(server) }),
  );
  await page.route("**/api/v1/group-invites/*/join", (route: Route) => {
    server.joins += 1;
    if (server.joinStatus === 409) {
      server.myStatus = "declined";
      return route.fulfill({
        status: 409,
        contentType: "application/problem+json",
        body: JSON.stringify({ type: "https://courtal.app/problems/request-declined", status: 409 }),
      });
    }
    const status = server.linkJoin === "instant" ? "member" : "requested";
    server.myStatus = status;
    return route.fulfill({ json: { groupId: GROUP_ID, status } });
  });
  await page.route(`**/api/v1/groups/${GROUP_ID}/invitation/*`, (route: Route) => {
    const action = new URL(route.request().url()).pathname.split("/").pop()!;
    server.answers.push(action);
    if (action === "accept") {
      server.myStatus = "member";
      return route.fulfill({ json: {} });
    }
    server.myStatus = null;
    return route.fulfill({ status: 204 });
  });
  return server;
}

async function signedIn(page: Page, baseURL: string | undefined) {
  await page.context().addCookies([{ name: "courtal_signed_in", value: "1", url: baseURL! }]);
}

/** Just signed up: the email is not confirmed yet. */
const ANA = {
  id: "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63",
  email: "ana@example.com",
  emailConfirmedAt: null,
  firstName: "Ana",
  lastName: null,
  cityId: "cluj",
  place: null,
  location: null,
  mainSport: "all",
  language: "en",
  languageSetByHand: false,
  avatarUrl: null,
  sports: [],
  signInMethods: ["email"],
  createdAt: "2026-12-09T10:00:00Z",
};

const button = (page: Page, name: string) => page.getByRole("button", { name });

test.describe("A group's link, signed out", () => {
  test.use({ signedIn: false });

  test("shows the group and its organiser, never its members, and asks to sign up first", async ({
    page,
  }) => {
    await setUp(page);
    await page.goto("/j/V6MR");
    await expect(page.getByRole("heading", { level: 1, name: "Volei miercuri" })).toBeVisible();
    await expect(page.getByText("Radu invited you", { exact: true })).toBeVisible();
    await expect(page.getByText("Volleyball, Cluj-Napoca")).toBeVisible();
    await expect(page.getByText("Radu accepts new members first.")).toBeVisible();
    // No list of members, and no count of them.
    await expect(page.getByRole("list")).toHaveCount(0);
    await expect(page.getByText(/\d+ members?/)).toHaveCount(0);
    await expectLayoutOk(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);

    await button(page, "Ask to join").click();
    // Create account opens, and the person comes back here after.
    await expect(page).toHaveURL(/\/welcome\?next=%2Fj%2FV6MR&sheet=signup$/);
  });

  test("asks to join by itself once they are back with an account, and says to confirm the email", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page);
    await page.goto("/j/V6MR");
    await button(page, "Ask to join").click();
    await expect(page).toHaveURL(/\/welcome\?next=/);
    await signedIn(page, baseURL);
    await page.route("**/api/v1/me", (route) => route.fulfill({ json: ANA }));
    await page.goto("/j/V6MR");
    await expect(page.getByRole("heading", { name: "Request sent" })).toBeVisible();
    expect(server.joins).toBe(1);
    await expect(page.getByText(/^Confirm ana@example\.com from the email we sent/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Send the link again" })).toBeVisible();
    await expectLayoutOk(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test("says when the link leads to no group", async ({ page }) => {
    await page.goto("/j/NOPE!");
    await expect(page.getByRole("heading", { name: "Group not found" })).toBeVisible();
  });
});

test.describe("A group's link, signed in", () => {
  test("asks to join a group that needs the organiser's yes, then waits for them", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page);
    await signedIn(page, baseURL);
    await page.goto("/j/V6MR");
    await button(page, "Ask to join").click();
    await expect(page.getByRole("heading", { name: "Request sent" })).toBeFocused();
    await expect(page.getByText("Waiting for Radu to accept you")).toBeVisible();
    await expect(button(page, "Ask to join")).toHaveCount(0);
    expect(server.joins).toBe(1);
    await expectLayoutOk(page);
  });

  test("joins straight away when the link lets you in", async ({ page, baseURL }) => {
    const server = await setUp(page, { linkJoin: "instant" });
    await signedIn(page, baseURL);
    await page.goto("/j/V6MR");
    await button(page, "Join group").click();
    await expect(page.getByRole("heading", { name: "You're in the group." })).toBeVisible();
    await expect(page.getByRole("link", { name: "Open the group" })).toHaveAttribute(
      "href",
      `/games?sheet=group:${GROUP_ID}`,
    );
    expect(server.joins).toBe(1);
  });

  test("accepts the organiser's invitation", async ({ page, baseURL }) => {
    const server = await setUp(page, { myStatus: "invited" });
    await signedIn(page, baseURL);
    await page.goto("/j/V6MR");
    await expect(page.getByText("Radu added you to this group. Join it?")).toBeVisible();
    await expect(button(page, "Ask to join")).toHaveCount(0);
    await expectLayoutOk(page);
    await button(page, "Accept").click();
    await expect(page.getByRole("heading", { name: "You're in the group." })).toBeVisible();
    expect(server.answers).toEqual(["accept"]);
  });

  test("declines the organiser's invitation", async ({ page, baseURL }) => {
    const server = await setUp(page, { myStatus: "invited" });
    await signedIn(page, baseURL);
    await page.goto("/j/V6MR");
    await button(page, "Decline").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Invitation declined.")).toBeVisible();
    await expect(page.getByRole("button")).toHaveCount(0);
    expect(server.answers).toEqual(["decline"]);
  });

  test("shows a removed or declined person a plain line and no button", async ({ page, baseURL }) => {
    await setUp(page, { myStatus: "declined" });
    await signedIn(page, baseURL);
    await page.goto("/j/V6MR");
    await expect(page.getByText("You can't join this group from this link.")).toBeVisible();
    await expect(page.getByRole("button")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Open Courtal" })).toHaveAttribute("href", "/games");
  });

  test("says so when the organiser declined you since the page opened", async ({ page, baseURL }) => {
    await setUp(page, { joinStatus: 409 });
    await signedIn(page, baseURL);
    await page.goto("/j/V6MR");
    await button(page, "Ask to join").click();
    await expect(page.getByText("You can't join this group from this link.")).toBeVisible();
    await expect(button(page, "Ask to join")).toHaveCount(0);
  });

  test("tells the organiser it is their group", async ({ page, baseURL }) => {
    await setUp(page, { myStatus: "organiser" });
    await signedIn(page, baseURL);
    await page.goto("/j/V6MR");
    await expect(page.getByRole("heading", { name: "This is your group." })).toBeVisible();
    await expect(page.getByRole("link", { name: "Open the group" })).toBeVisible();
  });

  test.describe("in Romanian", () => {
    test.use({ locale: "ro-RO" });

    test("shows the link and joins in Romanian", async ({ page, baseURL }) => {
      await setUp(page);
      await signedIn(page, baseURL);
      await page.goto("/j/V6MR");
      await expect(page.getByText("Radu te-a invitat", { exact: true })).toBeVisible();
      await expect(page.getByText("Volei, Cluj-Napoca")).toBeVisible();
      await button(page, "Cere să intri").click();
      await expect(page.getByText("Aștepți ca Radu să te accepte")).toBeVisible();
      await expectLayoutOk(page);
    });
  });
});
