import type { Metadata } from "next";

import styles from "./page.module.css";
import { SheetsDemo } from "./sheets-demo";

// A test page for the team and the agents, not a product screen: a demo sheet, a sheet opened from it and
// a dialog, to try swiping, the backdrop, Escape, stacking and the back button. It is not linked from
// anywhere and not indexed. The component gallery (COURTAL-46) takes it over.
export const metadata: Metadata = {
  title: "Sheets",
  robots: { index: false, follow: false },
};

export default function SheetsPage() {
  return (
    <main className={styles.page}>
      <h1 className="text-screen-title">Sheets</h1>
      <p className="text-secondary">
        Swipe a sheet down, tap the backdrop or press Escape to close it. The back button closes the top
        sheet. On a wide screen the first sheet opens as a side panel and the dialog in the middle.
      </p>
      <SheetsDemo />
    </main>
  );
}
