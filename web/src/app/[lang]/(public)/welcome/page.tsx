import { MapBackground } from "@/components/shell";
import { getMessages } from "@/i18n/server";

import styles from "./welcome.module.css";

/**
 * Welcome, for visitors without an account. For now only its frame: the dark Cluj map, the wordmark and
 * the tagline. Get started and I have an account arrive with the sign-up stories (E2).
 */
export default async function WelcomePage() {
  const t = await getMessages();
  return (
    <main className={styles.page}>
      <MapBackground tone="dark" />
      <h1 className={styles.wordmark} aria-label="Courtal">
        <svg width="250" height="90" viewBox="0 0 280 100" aria-hidden="true">
          <path
            d="M74 14H40C24 14 14 24 14 40v24c0 16 10 26 26 26h34"
            fill="none"
            stroke="var(--color-green)"
            strokeWidth="13"
            strokeLinecap="round"
          />
          <circle cx="57" cy="53.5" r="19.5" fill="var(--color-white)" />
          <circle cx="57" cy="53.5" r="12" fill="var(--color-green)" />
          <text
            x="84"
            y="72"
            fill="var(--color-white)"
            fontFamily="var(--font-sans)"
            fontSize="68"
            fontWeight="600"
            letterSpacing="-1"
          >
            urtal
          </text>
        </svg>
      </h1>
      <p className={styles.tagline}>{t.welcome.tagline}</p>
    </main>
  );
}
