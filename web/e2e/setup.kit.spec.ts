import { expect, test } from "./fixtures";

// The `kit` project exists to compare screens with kit/screenshots/ (390 x 844 at 2x). Screens add their
// comparisons as *.kit.spec.ts files. This one only checks that the project has the screenshots' size.
test("the kit project matches the size of the kit's screenshots", async ({ page }) => {
  await page.goto("/");

  const size = await page.evaluate(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
    scale: window.devicePixelRatio,
  }));
  expect(size).toEqual({ width: 390, height: 844, scale: 2 });
});
