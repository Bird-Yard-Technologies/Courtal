// Makes the PNG icons from src/app/icon.svg: the web app manifest's icons, the iPhone Home Screen icon and
// the icons a push notification shows (COURTAL-80). Run it again when the icon changes:
//   node scripts/generate-icons.mjs
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

// sharp is installed with Next.js, which uses it for images.
import sharp from "sharp";

const web = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const icon = await readFile(path.join(web, "src", "app", "icon.svg"), "utf8");

// The same mark on a full square: phones cut the corners themselves, and a transparent corner shows black.
const square = icon.replace('rx="22"', 'rx="0"');
if (square === icon) throw new Error("icon.svg no longer has the rounded square this script expects.");

// The mark alone in white, for Android's status bar, which only uses the icon's shape.
const badge = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><path d="M76 16H42C27 16 17 26 17 41v18c0 15 10 25 25 25h34" fill="none" stroke="#FFFFFF" stroke-width="14" stroke-linecap="round"/><circle cx="58" cy="50" r="14" fill="#FFFFFF"/></svg>`;

const png = (svg, size) =>
  sharp(Buffer.from(svg), { density: 72 * (size / 100) * 4 })
    .resize(size, size)
    .png()
    .toBuffer();

// Next to the code that imports them: the production image has no public folder.
const icons = "src/features/notifications/icons";
const files = [
  [`${icons}/icon-192.png`, icon, 192],
  [`${icons}/icon-512.png`, icon, 512],
  [`${icons}/icon-maskable-512.png`, square, 512],
  [`${icons}/badge-96.png`, badge, 96],
  ["src/app/apple-icon.png", square, 180],
];
for (const [file, svg, size] of files) {
  await writeFile(path.join(web, file), await png(svg, size));
  console.log(`Wrote ${file}`);
}
