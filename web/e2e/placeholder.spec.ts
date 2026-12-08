import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

test.describe("placeholder page", () => {
  test("loads and shows that the API answered", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1, name: "Courtal" })).toBeVisible();
    await expect(page.getByRole("status")).toHaveAttribute("data-api", "ok");
    await expect(page.getByRole("status")).toHaveText(/^Connected to \S+ \S+\.$/);
    await expectLayoutOk(page);
  });

  test.describe("in Romanian", () => {
    test.use({ locale: "ro-RO" });

    test("speaks Romanian when the browser does (decision D4)", async ({ page }) => {
      await page.goto("/");

      await expect(page.getByRole("status")).toHaveText(/^Conectat la \S+ \S+\.$/);
      await expect(page.locator("[lang=ro]")).toBeVisible();
    });
  });

  test("forwards /api to the backend, so the browser can call it on the website's own address", async ({
    request,
  }) => {
    const response = await request.get("/api/v1/version");

    expect(response.ok()).toBe(true);
    expect(await response.json()).toMatchObject({ name: expect.any(String), version: expect.any(String) });
  });
});
