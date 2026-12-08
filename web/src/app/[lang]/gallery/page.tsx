import Link from "next/link";
import { Suspense } from "react";

import { BackendStatus } from "./backend-status";
import { GALLERY } from "./catalogue";
import styles from "./page.module.css";

export default function GalleryPage() {
  return (
    <main className={styles.page}>
      <h1 className="text-screen-title">Gallery</h1>
      <p className="text-secondary">
        Every component in every state, to compare with kit/screenshots/. Open it at 390 x 844 to match the
        screenshots.
      </p>
      <Suspense fallback={<p className={styles.status} aria-busy="true" />}>
        <BackendStatus />
      </Suspense>
      <ul className={styles.list}>
        {GALLERY.map((entry) => (
          <li key={entry.href}>
            <Link href={entry.href} className={styles.entry}>
              <span className="text-card-title">{entry.title}</span>
              <span className="text-secondary">{entry.about}</span>
              {entry.components.length > 0 && (
                <span className={`text-caption ${styles.components}`}>{entry.components.join(", ")}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
