import type { Metadata } from "next";

import { ResetPasswordForm } from "@/features/auth/ResetPasswordForm";
import styles from "@/features/auth/auth.module.css";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getMessages();
  // The address carries the reset token: never pass it on to another site.
  return { title: t.resetPassword.title, referrer: "no-referrer" };
}

/** Where the password reset email leads: /reset-password?token=... (COURTAL-51). */
export default async function ResetPasswordPage() {
  const t = await getMessages();
  return (
    <main className={styles.resetPage}>
      <h1 className="text-sheet-title">{t.resetPassword.title}</h1>
      <ResetPasswordForm />
    </main>
  );
}
