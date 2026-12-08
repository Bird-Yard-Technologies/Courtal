// Renders the desktop mock-ups to PNG at 1280 x 800, the width COURTAL-39 asks for.
// Run from web/: node design/desktop/render.mjs
import { chromium } from "@playwright/test";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const pages = ["home", "organise", "games", "invite"];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
for (const name of pages) {
  await page.goto(pathToFileURL(join(here, `${name}.html`)).href, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  const font = await page.evaluate(() => document.fonts.check("600 16px Outfit"));
  if (!font) throw new Error(`Outfit did not load for ${name}.html`);
  await page.screenshot({ path: join(here, `${name}.png`) });
  console.log(`${name}.png`);
}
await browser.close();
