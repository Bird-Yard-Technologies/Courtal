"use client";

import { useState } from "react";

import { signOut } from "@/features/auth/auth-api";
import { useMessages } from "@/i18n/client";
import { resetMe } from "@/lib/me";
import { forgetSession, navigation } from "@/lib/session";
import { WELCOME_PATH } from "@/lib/session-paths";

import { forgetKept } from "./calendar/kept";
import styles from "./frame.module.css";
import { Button, type ButtonProps } from "./ui";

/** Signs out of the calendar and goes to its Welcome. Courtal's own session, if any, stays. */
export function SignOutButton({ size }: Pick<ButtonProps, "size">) {
  const t = useMessages().profile;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function leave() {
    if (busy) return;
    setFailed(false);
    setBusy(true);
    if (await signOut()) {
      // Loads Welcome afresh, so nothing of the venue is left in this browser.
      forgetSession();
      forgetKept();
      resetMe();
      navigation.go(WELCOME_PATH);
      return;
    }
    setBusy(false);
    setFailed(true);
  }

  return (
    <>
      <Button size={size} onClick={leave} aria-busy={busy || undefined}>
        {t.signOut}
      </Button>
      {failed && (
        <p role="alert" className={styles.error}>
          {t.signOutFailed}
        </p>
      )}
    </>
  );
}
