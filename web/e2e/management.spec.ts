import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import { ME } from "./profile-fixtures";
import { setUp } from "./session-backend";

// The venue calendar has its own address (decision D31, src/lib/management-host.ts) and is used on
// computers first; phones and tablets come with COURTAL-245. So these tests always use computer sizes,
// and only run in the projects that still differ then: one per browser engine, and text zoom.
const PORT = process.env.E2E_PORT ?? 3100;
const MANAGEMENT = `http://management.localhost:${PORT}`;
const COURTAL = `http://localhost:${PORT}`;

test.use({
  baseURL: MANAGEMENT,
  locale: "ro-RO",
  viewport: { width: 1280, height: 800 },
  isMobile: false,
  hasTouch: false,
});

test.beforeEach(({}, testInfo) => {
  const projects = ["android-large", "desktop", "iphone-kit-size", "text-zoom-200"];
  test.skip(!projects.includes(testInfo.project.name), "Runs at computer sizes, once per browser engine.");
});

test("the management address shows its own pages, and the menu moves between them", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Rezervări | Courtal");
  // The day, with its courts as columns.
  await expect(page.getByRole("heading", { level: 2, name: "Teren 1" })).toBeVisible();
  const menu = page.getByRole("navigation");
  await expect(menu.getByRole("link", { name: "Rezervări" })).toHaveAttribute("aria-current", "page");

  await menu.getByRole("link", { name: "Setări" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${MANAGEMENT}/settings`);
  await expect(page.getByRole("heading", { level: 1, name: "Terenuri" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Setări" })).toHaveAttribute("aria-current", "page");
  await expect(menu.getByRole("link", { name: "Rezervări" })).not.toHaveAttribute("aria-current");

  await expectLayoutOk(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("neither address shows the other one's pages", async ({ page }) => {
  // Courtal's pages, on the management address.
  for (const path of ["/games", "/ro/courts", "/profile"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: "Pagina nu există" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Setări" })).toBeVisible();
  }
  await page.getByRole("link", { name: "Mergi la rezervări" }).click();
  await expect(page).toHaveURL(`${MANAGEMENT}/`);

  // The management pages, on Courtal's address.
  for (const path of ["/management", "/ro/management/settings", "/management/gallery"]) {
    await page.goto(COURTAL + path);
    await expect(page.getByRole("heading", { level: 1, name: "Pagina nu există" })).toBeVisible();
    await expect(page.getByText("Administrare")).toHaveCount(0);
  }
});

/** Answers the venue as a given account sees it. Without this, the mock server's venue has three courts. */
async function answerVenue(page: Page, answer: "no courts" | "no venue") {
  await page.route("**/api/v1/management/venue", (route) =>
    route.continue({
      headers: {
        ...route.request().headers(),
        prefer: answer === "no courts" ? "example=newVenue" : "code=403",
      },
    }),
  );
}

const sheet = (page: Page) => page.locator('dialog[data-sheet="signin"]');
const menu = (page: Page) => page.getByRole("navigation");

/** Fills in Welcome back, which must be open, and signs in. */
async function signIn(page: Page) {
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
  await sheet(page).getByRole("textbox", { name: "Email" }).fill("mihai@example.com");
  await sheet(page).getByRole("textbox", { name: "Parolă" }).fill("correct-horse-battery");
  await sheet(page).getByRole("button", { name: "Intră în cont", exact: true }).click();
}

const problem = (type: string, status: number) => ({
  status,
  contentType: "application/problem+json",
  body: JSON.stringify({ type: `https://courtal.app/problems/${type}`, title: type, status }),
});

test.describe("signing in", () => {
  test.use({ signedIn: false });

  test("a signed-out visitor reaches the calendar's own Welcome, signs in and is taken back", async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL);
    await page.goto("/settings");
    await expect(page).toHaveURL(`${MANAGEMENT}/welcome?next=%2Fsettings`);
    await expect(page.getByText("Administrare")).toBeVisible();
    // Accounts come from the team: there is nothing here to create one with.
    await expect(page.getByRole("button", { name: "Începe" })).toHaveCount(0);
    await expectLayoutOk(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await page.getByRole("button", { name: "Intră în cont", exact: true }).click();
    await expect(sheet(page).getByRole("heading", { name: "Bine ai revenit" })).toBeVisible();
    await expect(sheet(page).getByText(/Apple|Google/)).toHaveCount(0);
    await signIn(page);
    await expect(page).toHaveURL(`${MANAGEMENT}/settings`);
    await expect(page.getByText("Baza demo Courtal")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Terenuri" })).toBeVisible();
  });

  test("a wrong password says so and stays on the sheet", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await page.route("**/api/v1/auth/sign-in", (route) => route.fulfill(problem("invalid-credentials", 401)));
    await page.goto("/welcome?sheet=signin");
    await signIn(page);
    await expect(sheet(page).getByText("Email sau parolă greșită.")).toBeVisible();
    await expect(page).toHaveURL(/\/welcome/);
  });

  test("a forgotten password asks for a link that opens the calendar", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    const asked: unknown[] = [];
    await page.route("**/api/v1/auth/password-reset", (route) => {
      asked.push(route.request().postDataJSON());
      return route.fulfill({ status: 202 });
    });
    await page.goto("/welcome?sheet=signin");
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
    await sheet(page).getByRole("textbox", { name: "Email" }).fill("mihai@example.com");
    await sheet(page).getByRole("button", { name: "Ai uitat parola?" }).click();
    await expect(page.getByRole("status").getByText("Link de resetare trimis")).toBeVisible();
    expect(asked).toEqual([{ email: "mihai@example.com", site: "management" }]);
  });

  test("an invitation leads from its link to the calendar", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    const asked: unknown[] = [];
    await page.route("**/api/v1/auth/password-reset/confirm", (route) => {
      asked.push(route.request().postDataJSON());
      return route.fulfill({ status: 204 });
    });
    await answerVenue(page, "no courts");
    await page.goto("/reset-password?token=inv_123");
    await page.getByLabel("Parolă nouă").fill("correct-horse-battery");
    await page.getByRole("button", { name: "Salvează parola" }).click();
    await page.getByRole("link", { name: "Intră în cont" }).click();
    await signIn(page);
    // A venue without courts starts with the first one, not with an empty calendar.
    await expect(page).toHaveURL(`${MANAGEMENT}/settings`);
    await expect(page.getByRole("heading", { level: 1, name: "Terenuri" })).toBeVisible();
    expect(asked).toEqual([{ token: "inv_123", newPassword: "correct-horse-battery" }]);
  });

  test("a player's account reads that it has no venue, and can sign out", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await answerVenue(page, "no venue");
    await page.goto("/welcome?sheet=signin");
    await signIn(page);
    await expect(page.getByText("Contul acesta nu administrează nicio bază.")).toBeVisible();
    await expect(menu(page)).toHaveCount(0);
    await expectLayoutOk(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await page.getByRole("button", { name: "Ieși din cont" }).click();
    await expect(page).toHaveURL(`${MANAGEMENT}/welcome`);
  });
});

test("signing out, from the name at the bottom of the menu, closes the calendar", async ({
  page,
  baseURL,
}) => {
  await setUp(page, baseURL);
  await page.goto("/");
  const person = page.getByRole("button", { name: ME.firstName, exact: true });
  const card = page.getByRole("dialog", { name: ME.firstName, exact: true });
  await person.click();
  await expect(card).toBeFocused();
  await expectLayoutOk(page, { within: '[role="dialog"]' });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await expect(person).toBeFocused();

  // When the backend does not answer, the person stays and can try again.
  await page.route("**/api/v1/auth/sign-out", (route) => route.abort(), { times: 1 });
  await person.click();
  await card.getByRole("button", { name: "Ieși din cont" }).click();
  await expect(card.getByRole("alert")).toBeVisible();
  await card.getByRole("button", { name: "Ieși din cont" }).click();
  await expect(page).toHaveURL(`${MANAGEMENT}/welcome`);

  await page.goto("/settings");
  await expect(page).toHaveURL(`${MANAGEMENT}/welcome?next=%2Fsettings`);
});

test("a venue that cannot be loaded can be tried again", async ({ page }) => {
  await page.route("**/api/v1/management/venue", (route) => route.abort(), { times: 1 });
  await page.goto("/");
  await expect(page.getByText("Baza ta nu a putut fi încărcată.")).toBeVisible();
  await page.getByRole("button", { name: "Încearcă din nou" }).click();
  // The day, with its courts as columns.
  await expect(page.getByRole("heading", { level: 2, name: "Teren 1" })).toBeVisible();
});

test.describe("the shared parts", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/gallery");
  });

  test("the side panel works with the keyboard, and closes with X, Escape and a click outside", async ({
    page,
  }) => {
    const opener = page.getByRole("button", { name: "Rezervare" });
    const panel = page.getByRole("dialog", { name: "Modifică" });
    const open = async () => {
      await opener.focus();
      await page.keyboard.press("Enter");
      await expect(panel.getByLabel("Nume")).toBeFocused();
    };

    await open();
    // The calendar makes room for it, instead of being covered.
    const main = await page.getByRole("heading", { level: 1 }).locator("..").boundingBox();
    const box = await panel.boundingBox();
    expect(main!.x + main!.width).toBeLessThanOrEqual(box!.x + 1);

    const court = panel.getByRole("radiogroup", { name: "Teren" });
    await court.getByRole("radio", { name: "Teren 2" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(court.getByRole("radio", { name: "Teren 3" })).toBeChecked();
    await panel.getByLabel("Ora").selectOption("19:30");
    await expect(panel).toBeVisible();

    await expectLayoutOk(page, { within: '[role="dialog"]' });
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(opener).toBeFocused();

    await open();
    await panel.getByRole("button", { name: "Închide" }).click();
    await expect(panel).toBeHidden();
    await expect(opener).toBeFocused();

    await open();
    await page.getByRole("heading", { level: 1 }).click();
    await expect(panel).toBeHidden();
  });

  test("the small card opens next to its booking, and another booking's replaces it", async ({
    page,
    textZoom,
  }) => {
    const booking = page.getByRole("button", { name: "Ionescu D." });
    const card = page.getByRole("dialog", { name: "Ionescu D." });
    await booking.click();
    await expect(card).toBeFocused();
    const [from, to] = [await booking.boundingBox(), await card.boundingBox()];
    // At 200% text there is no room next to it, and the card only has to be on the screen.
    if (textZoom === 1) expect(to!.x).toBeGreaterThan(from!.x + from!.width);
    expect(to!.x).toBeGreaterThanOrEqual(0);
    expect(to!.x + to!.width).toBeLessThanOrEqual(1280);

    await expectLayoutOk(page, { within: '[role="dialog"]' });
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();
    await expect(booking).toBeFocused();

    // The first card covers the other booking, so the keyboard goes there.
    await booking.click();
    await page.getByRole("button", { name: "Iarina" }).focus();
    await page.keyboard.press("Enter");
    await expect(card).toBeHidden();
    await expect(page.getByRole("dialog", { name: "Iarina" })).toBeVisible();

    await page.getByRole("heading", { level: 1 }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("the message can be taken back", async ({ page }) => {
    await page.getByRole("button", { name: "Arată mesajul" }).click();
    const message = page.getByRole("status").getByText("Teren 4 e în calendar");
    await expect(message).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("status").getByRole("button", { name: "Renunță" }).click();
    await expect(message).toHaveCount(0);
  });
});
