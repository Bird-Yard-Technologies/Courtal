import { GALLERY } from "../src/app/[lang]/gallery/catalogue";
import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

test.describe("component gallery", () => {
  test("lists every gallery page, and each one opens", async ({ page }) => {
    await page.goto("/gallery");
    await expect(page.getByRole("heading", { level: 1, name: "Gallery" })).toBeVisible();
    await expect(page.locator("[lang=en]").first()).toBeVisible();
    await expectLayoutOk(page);

    for (const entry of GALLERY) {
      await page.goto("/gallery");
      await page.getByRole("link", { name: new RegExp(`^${entry.title}`) }).click();
      await expect(page).toHaveURL(entry.href);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
  });

  test("shows that the API answered", async ({ page }) => {
    await page.goto("/gallery");
    await expect(page.getByRole("status")).toHaveAttribute("data-api", "ok");
    await expect(page.getByRole("status")).toHaveText(/^Connected to \S+ \S+\.$/);
  });

  test("forwards /api to the backend, so the browser can call it on the website's own address", async ({
    request,
  }) => {
    const response = await request.get("/api/v1/version");

    expect(response.ok()).toBe(true);
    expect(await response.json()).toMatchObject({ name: expect.any(String), version: expect.any(String) });
  });
});
