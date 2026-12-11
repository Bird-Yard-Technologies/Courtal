"use client";

import { Button } from "@/components/controls";
import { openSheet } from "@/components/sheet";
import { useMessages } from "@/i18n/client";

import styles from "./auth.module.css";
import { SIGN_IN_SHEET, SIGN_UP_SHEET } from "./sheet-names";

/** Welcome's two buttons: Get started opens Create account, I have an account opens Welcome back. */
export function WelcomeActions() {
  const t = useMessages().welcome;
  return (
    <div className={styles.welcomeActions}>
      <Button fullWidth onClick={() => openSheet(SIGN_UP_SHEET)}>
        {t.getStarted}
      </Button>
      <button type="button" className={styles.haveAccount} onClick={() => openSheet(SIGN_IN_SHEET)}>
        {t.haveAccount}
      </button>
    </div>
  );
}
