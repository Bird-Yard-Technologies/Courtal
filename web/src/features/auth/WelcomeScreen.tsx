import { Toaster, Wordmark } from "@/components/chrome";
import { MapBackground } from "@/components/shell";
import { getLanguage, getMessages } from "@/i18n/server";
import { homeReference } from "@/lib/reference/seed";

import { AuthSheets } from "./AuthSheets";
import { WelcomeActions } from "./WelcomeActions";
import styles from "./welcome.module.css";

/**
 * Welcome, for visitors without an account (screenshot 01-welcome): the dark map of the city, the city, the
 * wordmark and the tagline, then Get started and I have an account, which open the Create account and
 * Welcome back sheets.
 *
 * @param management the venue calendar's Welcome (decision D31): the same page on a darker map, with
 *   "Management" in place of the tagline and only Sign in, as the team creates those accounts.
 */
export async function WelcomeScreen({ management = false }: { management?: boolean }) {
  const t = await getMessages();
  const city = homeReference(await getLanguage()).cities.cluj;
  return (
    <main className={styles.page} data-management={management || undefined}>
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
        <p className={styles.tagline}>{management ? t.management.title : t.welcome.tagline}</p>
      </div>
      <WelcomeActions management={management} />
      {/* The map behind the page is drawn from OpenStreetMap's data (COURTAL-259). */}
      <a
        className={styles.mapCredit}
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
      >
        {t.welcome.mapCredit}
      </a>
      <AuthSheets management={management} />
      <Toaster />
    </main>
  );
}
