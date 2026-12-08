import { readFileSync } from "node:fs";
import path from "node:path";

import type { Metadata } from "next";

import { ChromeDemo } from "./chrome-demo";
import styles from "./page.module.css";

// A test page for the team and the agents, not a product screen: the toast, confirm dialogs, header pills,
// tab bar and the corner slot, next to the matching parts of kit/screenshots/. It is not linked from anywhere
// and not indexed. The component gallery (COURTAL-46) takes it over.
export const metadata: Metadata = {
  title: "Chrome",
  robots: { index: false, follow: false },
};

/** The organiser of the seed's first open game, for "Leave this game?". Read when the page is built. */
function sampleOrganiser(): string {
  const file = path.join(process.cwd(), "..", "kit", "data", "seed.json");
  const seed = JSON.parse(readFileSync(file, "utf8")) as { SAMPLE_OPEN_GAMES: Array<{ org: string }> };
  return seed.SAMPLE_OPEN_GAMES[0].org;
}

export default function ChromePage() {
  return (
    <main className={styles.page}>
      <h1 className="text-screen-title">Chrome</h1>
      <p className="text-secondary">
        The pieces that frame every screen, from src/components/chrome, next to the kit&apos;s screenshots.
      </p>
      <ChromeDemo organiser={sampleOrganiser()} />
    </main>
  );
}
