import type { Metadata } from "next";

import { ConfirmEmail } from "@/features/auth/ConfirmEmail";
import styles from "@/features/auth/auth.module.css";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getMessages();
  // The address carries the confirmation token: never pass it on to another site.
  return { title: t.confirmEmail.title, referrer: "no-referrer" };
}

/** Where the confirmation email leads: /confirm-email?token=... (COURTAL-168). It needs no account. */
export default async function ConfirmEmailPage() {
  const t = await getMessages();
  return (
    <main className={styles.resetPage}>
      <h1 className="text-sheet-title">{t.confirmEmail.title}</h1>
      <ConfirmEmail />
    </main>
  );
}
