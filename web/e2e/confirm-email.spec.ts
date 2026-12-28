import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * Email confirmation (COURTAL-168, decision D29 Q1): the page the emailed link opens, and the line on
 * Profile while the email is not confirmed. The tests play the backend with page.route.
 */

const problem = (type: string, status: number) => ({
  status,
  contentType: "application/problem+json",
  body: JSON.stringify({ type: `https://courtal.app/problems/${type}`, title: type, status }),
});

type Server = { confirmed: string[]; sent: number };

async function setUp(
  page: Page,
  answers: { confirm?: number; send?: number; taken?: boolean } = {},
): Promise<Server> {
  const server: Server = { confirmed: [], sent: 0 };
  await page.route("**/api/v1/auth/csrf", (route: Route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/auth/email-confirmation/confirm", (route: Route) => {
    server.confirmed.push((route.request().postDataJSON() as { token: string }).token);
    const status = answers.confirm ?? 204;
    if (status === 204) return route.fulfill({ status: 204 });
    return route.fulfill(
      problem(
        answers.taken
          ? "email-taken"
          : status === 409
            ? "confirmation-link-used"
            : "confirmation-link-expired",
        status,
      ),
    );
  });
  await page.route("**/api/v1/auth/email-confirmation", (route: Route) => {
    server.sent += 1;
    const status = answers.send ?? 202;
    if (status === 202) return route.fulfill({ status: 202 });
    return route.fulfill(problem(status === 401 ? "unauthorized" : "too-many-requests", status));
  });
  return server;
}

const status = (page: Page) => page.getByRole("main").getByRole("status");

test.describe("The confirmation link", () => {
  // The link may be opened in another browser than the one used to sign up: no session needed.
  test.use({ signedIn: false });

  test("confirms the email, and opens Courtal", async ({ page }) => {
    const server = await setUp(page);
    await page.goto("/confirm-email?token=ec_4d7a1f9c");
    await expect(page.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
    await expect(status(page).first()).toHaveText(
      "Your email is confirmed. Notification emails can reach you now.",
    );
    await expect(page.getByRole("link", { name: "Open Courtal" })).toHaveAttribute("href", /\/$/);
    // Once, even though React renders twice in development.
    expect(server.confirmed).toEqual(["ec_4d7a1f9c"]);
    await expectLayoutOk(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test("says when the link was already used", async ({ page }) => {
    await setUp(page, { confirm: 409 });
    await page.goto("/confirm-email?token=ec_used");
    await expect(status(page).first()).toHaveText("Your email is already confirmed.");
    await expect(page.getByRole("link", { name: "Open Courtal" })).toBeVisible();
  });

  test("says when another account took the new email meanwhile (COURTAL-201)", async ({ page }) => {
    await setUp(page, { confirm: 409, taken: true });
    await page.goto("/confirm-email?token=ec_new");
    await expect(status(page).first()).toHaveText(
      "Another account uses this email now. Your email has not changed.",
    );
    await expect(page.getByRole("link", { name: "Open Courtal" })).toBeVisible();
    await expectLayoutOk(page);
  });

  test("says when the link has expired, and sends it again only once signed in", async ({ page }) => {
    const server = await setUp(page, { confirm: 410, send: 401 });
    await page.goto("/confirm-email?token=ec_old");
    await expect(status(page).first()).toHaveText("This link has expired.");
    await page.getByRole("button", { name: "Send the link again" }).click();
    await expect(page.getByText("Sign in, then send the link again from Profile.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/welcome?sheet=signin&next=%2Fprofile",
    );
    expect(server.sent).toBe(1);
    await expectLayoutOk(page);
  });

  test("treats a link with no token as expired", async ({ page }) => {
    const server = await setUp(page);
    await page.goto("/confirm-email");
    await expect(status(page).first()).toHaveText("This link has expired.");
    expect(server.confirmed).toEqual([]);
  });

  test.describe("in Romanian", () => {
    test.use({ locale: "ro-RO" });

    test("confirms the email in Romanian", async ({ page }) => {
      await setUp(page);
      await page.goto("/confirm-email?token=ec_4d7a1f9c");
      await expect(page.getByRole("heading", { name: "Confirmă emailul" })).toBeVisible();
      await expect(status(page).first()).toHaveText(
        "Emailul tău este confirmat. Acum poți primi emailuri de notificare.",
      );
      await expectLayoutOk(page);
    });
  });
});

test.describe("The expired link, signed in", () => {
  test("sends a new link", async ({ page }) => {
    const server = await setUp(page, { confirm: 410 });
    await page.goto("/confirm-email?token=ec_old");
    await page.getByRole("button", { name: "Send the link again" }).click();
    await expect(page.getByText("A new link is on its way.")).toBeVisible();
    expect(server.sent).toBe(1);
  });
});

const ME = {
  id: "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63",
  email: "iarina@example.com",
  emailConfirmedAt: null as string | null,
  firstName: "Iarina",
  lastName: null,
  cityId: "cluj",
  place: null,
  location: null,
  mainSport: "all",
  language: "en",
  avatarUrl: null,
  sports: [],
  signInMethods: ["email"],
  createdAt: "2026-11-01T10:00:00Z",
};

test.describe("Profile, with the email not confirmed", () => {
  test("says notification emails start once it is, and sends the link again", async ({ page }) => {
    const server = await setUp(page);
    await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: ME }));
    await page.goto("/profile");
    await expect(
      page.getByText("Notification emails start once you confirm iarina@example.com."),
    ).toBeVisible();
    // Everything on Profile is there first: a part that arrives during the check moves what is below it.
    await page.waitForLoadState("networkidle");
    await expectLayoutOk(page);
    await page.getByRole("button", { name: "Send the link again" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Link sent to iarina@example.com" }),
    ).toBeVisible();
    expect(server.sent).toBe(1);
  });

  test("says so when too many links were asked for", async ({ page }) => {
    await setUp(page, { send: 429 });
    await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: ME }));
    await page.goto("/profile");
    await page.getByRole("button", { name: "Send the link again" }).focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("status").filter({ hasText: "Too many links in a short time. Try again later." }),
    ).toBeVisible();
  });

  test("shows no line once the email is confirmed", async ({ page }) => {
    await setUp(page);
    await page.route("**/api/v1/me", (route: Route) =>
      route.fulfill({ json: { ...ME, emailConfirmedAt: "2026-11-01T10:05:00Z" } }),
    );
    await page.goto("/profile");
    await expect(page.getByRole("heading", { name: "Profile" })).toBeAttached();
    await expect(page.getByText("Iarina", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Send the link again" })).toHaveCount(0);
  });
});
