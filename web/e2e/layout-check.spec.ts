import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

// Checks the checker: each broken page must fail with the right message, and a sound page must pass.

const page = (body: string) => `<!doctype html>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body { margin: 0; font: 16px sans-serif; } button { width: 48px; height: 48px; }</style>
<body>${body}</body>`;

async function layoutProblems(run: () => Promise<void>) {
  try {
    await run();
    return "";
  } catch (error) {
    return String(error);
  }
}

test.describe("layout check", () => {
  test("passes a sound page with a fixed bottom bar the content clears", async ({ page: p }) => {
    await p.setContent(
      page(`<main style="padding-bottom: 96px">
        <div style="height: 1500px"></div><button>Last</button></main>
        <nav style="position: fixed; left: 0; right: 0; bottom: 0; height: 80px; background: #eee">
          <button>Tab</button></nav>`),
    );
    await expectLayoutOk(p);
  });

  test("fails when the page scrolls sideways", async ({ page: p }) => {
    await p.setContent(page(`<div style="width: 2000px; height: 10px"></div>`));
    expect(await layoutProblems(() => expectLayoutOk(p))).toContain("The page scrolls sideways");
  });

  test("allows a horizontal scroller", async ({ page: p }) => {
    await p.setContent(
      page(`<div style="overflow-x: auto"><div style="width: 2000px; height: 10px"></div></div>`),
    );
    await expectLayoutOk(p);
  });

  test("fails when a tap target is smaller than 44 px", async ({ page: p }) => {
    await p.setContent(page(`<button style="width: 30px; height: 30px" aria-label="Close"></button>`));
    expect(await layoutProblems(() => expectLayoutOk(p))).toContain(
      'Tap target smaller than 44px (30 x 30): <button> "Close"',
    );
  });

  test("fails when the last control stays under a fixed bottom bar", async ({ page: p }) => {
    await p.setContent(
      page(`<main><div style="height: 1500px"></div><button>Last</button></main>
        <nav style="position: fixed; left: 0; right: 0; bottom: 0; height: 80px; background: #eee"></nav>`),
    );
    expect(await layoutProblems(() => expectLayoutOk(p))).toContain('Hidden under <nav>: <button> "Last"');
  });

  test("applies the project's text zoom", async ({ page: p, textZoom }) => {
    await p.goto("/");
    const rootFontSize = await p.evaluate(() => getComputedStyle(document.documentElement).fontSize);
    expect(rootFontSize).toBe(`${16 * textZoom}px`);
  });
});
