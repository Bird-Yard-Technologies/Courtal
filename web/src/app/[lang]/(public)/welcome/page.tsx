import { Toaster, Wordmark } from "@/components/chrome";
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
          <Wordmark width={250} height={90} />
        </h1>
        <p className={styles.tagline}>{t.welcome.tagline}</p>
      </div>
      <WelcomeActions />
      <AuthSheets />
      <Toaster />
    </main>
  );
}
