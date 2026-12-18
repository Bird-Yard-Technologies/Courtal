// Checks the website's speed against the performance budget in docs/quality-pass.md (COURTAL-105).
//
// Runs Lighthouse on a phone over slow mobile data (its default: 4x slower CPU, about 1.6 Mbps, 150 ms round
// trips) on Home, Games, the invite page and Welcome, three times each, and compares the median of each number
// with the budget. Exits with 1 when a page is over budget.
//
// Start a production build first, against the mock server or a real backend, then:
//   npm run lighthouse                         # http://localhost:3000
//   npm run lighthouse -- http://localhost:3121 --runs=1
//
// Playwright starts the browser (the same Chromium as the tests) and Lighthouse connects to it. Home and Games
// need an account: the script sets the session cookies the mock server accepts. Against a real backend, those
// two pages land on Welcome and their numbers say nothing.
import { chromium } from "@playwright/test";
import lighthouse from "lighthouse";

const args = process.argv.slice(2);
const base = (args.find((arg) => !arg.startsWith("--")) ?? "http://localhost:3000").replace(/\/$/, "");
const runs = Number(args.find((arg) => arg.startsWith("--runs="))?.slice(7) ?? 3);
const PORT = 9333;

/** The budget for a page: the median of each number must stay within it. */
const PUBLIC_BUDGET = { performance: 90, lcpMs: 2500, tbtMs: 300, cls: 0.1, totalKiB: 350, scriptKiB: 220 };
// Welcome and Home also load the map behind them (COURTAL-259), about 80 KiB, after the page has loaded.
const WELCOME_BUDGET = { ...PUBLIC_BUDGET, totalKiB: 400 };
const APP_BUDGET = { performance: 85, lcpMs: 2500, tbtMs: 500, cls: 0.1, totalKiB: 550, scriptKiB: 350 };

const pages = [
  { name: "Home", path: "/", signedIn: true, budget: APP_BUDGET },
  { name: "Games", path: "/games", signedIn: true, budget: APP_BUDGET },
  // Opened from a chat on mobile data, by people who have no account yet: the strictest budget.
  { name: "Invite", path: "/g/7KQ2", signedIn: false, budget: PUBLIC_BUDGET },
  { name: "Welcome", path: "/welcome", signedIn: false, budget: WELCOME_BUDGET },
];

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

async function measure(url, signedIn) {
  const browser = await chromium.launch({ args: [`--remote-debugging-port=${PORT}`] });
  const cdp = await chromium.connectOverCDP(`http://localhost:${PORT}`);
  try {
    if (signedIn) {
      await cdp
        .contexts()[0]
        .addCookies(
          ["courtal_signed_in", "courtal_session"].map((name) => ({ name, value: "1", url: base })),
        );
    }
    const { lhr } = await lighthouse(url, { port: PORT, logLevel: "error", onlyCategories: ["performance"] });
    const audit = (id) => lhr.audits[id].numericValue;
    const sizes = Object.fromEntries(
      lhr.audits["resource-summary"].details.items.map((item) => [
        item.resourceType,
        item.transferSize / 1024,
      ]),
    );
    return {
      performance: Math.round(lhr.categories.performance.score * 100),
      lcpMs: Math.round(audit("largest-contentful-paint")),
      tbtMs: Math.round(audit("total-blocking-time")),
      cls: Math.round(audit("cumulative-layout-shift") * 1000) / 1000,
      totalKiB: Math.round(sizes.total ?? 0),
      scriptKiB: Math.round(sizes.script ?? 0),
    };
  } finally {
    await cdp.close();
    await browser.close();
  }
}

let over = 0;
for (const page of pages) {
  const results = [];
  for (let run = 0; run < runs; run += 1) results.push(await measure(base + page.path, page.signedIn));
  const line = Object.entries(page.budget).map(([key, limit]) => {
    const value = median(results.map((result) => result[key]));
    // Performance is a score to stay above; the others are amounts to stay under.
    const ok = key === "performance" ? value >= limit : value <= limit;
    if (!ok) over += 1;
    return `${key} ${value}${ok ? "" : ` (budget ${limit})`}`;
  });
  console.log(`${page.name}: ${line.join(", ")}`);
}
if (over > 0) {
  console.error(`${over} number(s) over budget.`);
  process.exit(1);
}
console.log("Every page is within the budget.");
