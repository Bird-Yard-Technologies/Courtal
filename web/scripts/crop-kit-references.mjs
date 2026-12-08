// Cuts the parts of kit/screenshots/ that the controls gallery shows next to each control, so the page can
// put the website's controls beside the approved design. Run it again if a screenshot or a region changes:
//   node scripts/crop-kit-references.mjs
// Regions are in the screenshots' own pixels (780 x 1688, the 390 x 844 screen at 2x).
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

const SCREENSHOTS = new URL("../../kit/screenshots/", import.meta.url);
const OUT = new URL("../src/app/gallery/controls/kit/", import.meta.url);

const REGIONS = {
  "chips-light": ["05-find.png", 40, 340, 740, 105],
  "chips-wrapped": ["20-bug.png", 40, 405, 700, 290],
  segmented: ["05-find.png", 40, 730, 700, 100],
  days: ["05-find.png", 40, 950, 700, 145],
  "switch-off": ["05-find.png", 40, 1115, 700, 85],
  "switch-row": ["09-organise.png", 40, 595, 700, 135],
  "time-tiles": ["05-find.png", 40, 1190, 700, 300],
  primary: ["05-find.png", 40, 1500, 700, 140],
  "primary-disabled": ["11-invite.png", 40, 1500, 700, 140],
  "primary-dark": ["16-organiser.png", 40, 1500, 700, 140],
  "fresh-white": ["16-organiser.png", 40, 855, 700, 230],
  "row-buttons": ["16-organiser.png", 40, 1150, 700, 300],
  radios: ["11-invite.png", 40, 680, 700, 520],
  input: ["11-invite.png", 40, 1230, 700, 185],
  textarea: ["20-bug.png", 40, 725, 700, 340],
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 780, height: 1688 }, deviceScaleFactor: 1 });
for (const [name, [file, x, y, width, height]] of Object.entries(REGIONS)) {
  const png = await readFile(new URL(file, SCREENSHOTS));
  await page.setContent(
    `<style>body{margin:0}img{display:block}</style><img src="data:image/png;base64,${png.toString("base64")}">`,
  );
  await page.locator("img").evaluate((img) => img.decode());
  await page.screenshot({ path: fileURLToPath(new URL(`${name}.png`, OUT)), clip: { x, y, width, height } });
  console.log(`${name}.png from ${file}`);
}
await browser.close();
