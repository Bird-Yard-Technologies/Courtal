import { Toaster } from "@/components/chrome";
import { MapBackground } from "@/components/shell";
import { AuthSheets } from "@/features/auth/AuthSheets";
import { WelcomeActions } from "@/features/auth/WelcomeActions";
import { getLanguage, getMessages } from "@/i18n/server";
import { homeReference } from "@/lib/reference/seed";

import styles from "./welcome.module.css";

/**
 * Welcome, for visitors without an account (screenshot 01-welcome): the dark Cluj map, the city, the
 * wordmark and the tagline, then Get started and I have an account, which open the Create account and
 * Welcome back sheets.
 */
export default async function WelcomePage() {
  const t = await getMessages();
  const city = homeReference(await getLanguage()).cities.cluj;
  return (
    <main className={styles.page}>
      <MapBackground tone="dark" />
      <p className={styles.cityPill}>
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" fill="var(--color-green)" />
          <circle cx="12" cy="9.5" r="2.6" fill="var(--color-abyss)" />
        </svg>
        {city}
      </p>
      <div className={styles.brand}>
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
      </div>
      <WelcomeActions />
      <AuthSheets />
      <Toaster />
    </main>
  );
}
