// Cuts the parts of kit/screenshots/ that the gallery pages show next to each component (controls and
// chrome), so the pages can put the website's components beside the approved design. Run it again if a screenshot or a region changes:
//   node scripts/crop-kit-references.mjs
// Regions are in the screenshots' own pixels (780 x 1688, the 390 x 844 screen at 2x).
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

const SCREENSHOTS = new URL("../../kit/screenshots/", import.meta.url);
const CONTROLS = new URL("../src/app/[lang]/gallery/controls/kit/", import.meta.url);
const CHROME = new URL("../src/app/[lang]/gallery/chrome/kit/", import.meta.url);
const CARDS = new URL("../src/app/[lang]/gallery/cards/kit/", import.meta.url);

const CONTROL_REGIONS = {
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

const CHROME_REGIONS = {
  "header-pills": ["03-home.png", 20, 100, 740, 112],
  "bug-pill": ["03-home.png", 370, 10, 400, 84],
  "tab-bar": ["14-games.png", 20, 1500, 740, 160],
};

const CARD_REGIONS = {
  "game-card": ["14-games.png", 20, 735, 740, 330],
  "venue-card": ["12-courts.png", 20, 495, 740, 470],
  "venue-badge-mixed": ["12-courts.png", 40, 975, 740, 100],
  "avatar-rows": ["16-organiser.png", 60, 1160, 660, 280],
  "avatar-large": ["19-profile.png", 20, 100, 400, 170],
};

const REGIONS = [
  ...Object.entries(CONTROL_REGIONS).map(([name, region]) => [name, region, CONTROLS]),
  ...Object.entries(CHROME_REGIONS).map(([name, region]) => [name, region, CHROME]),
  ...Object.entries(CARD_REGIONS).map(([name, region]) => [name, region, CARDS]),
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 780, height: 1688 }, deviceScaleFactor: 1 });
for (const [name, [file, x, y, width, height], out] of REGIONS) {
  const png = await readFile(new URL(file, SCREENSHOTS));
  await page.setContent(
    `<style>body{margin:0}img{display:block}</style><img src="data:image/png;base64,${png.toString("base64")}">`,
  );
  await page.locator("img").evaluate((img) => img.decode());
  await page.screenshot({ path: fileURLToPath(new URL(`${name}.png`, out)), clip: { x, y, width, height } });
  console.log(`${name}.png from ${file}`);
}
await browser.close();
