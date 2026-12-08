import type { Metadata } from "next";

import { ControlsDemo } from "./controls-demo";
import styles from "./page.module.css";
import { loadGallerySeed } from "./seed";

// A gallery page: it shows every form control next to the part of kit/screenshots/ it comes from, so they can
// be compared. It is part of the component gallery (see ../layout.tsx).
export const metadata: Metadata = {
  title: "Form controls",
  robots: { index: false, follow: false },
};

export default function ControlsPage() {
  return (
    <main className={styles.page}>
      <h1 className="text-screen-title">Form controls</h1>
      <p className="text-secondary">
        Each control from src/components/controls, next to the same control in the kit&apos;s screenshots.
      </p>
      <ControlsDemo seed={loadGallerySeed()} />
    </main>
  );
}
