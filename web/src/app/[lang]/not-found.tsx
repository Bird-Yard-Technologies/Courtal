import Link from "next/link";

import { buttonClassName } from "@/components/controls";
import { getMessages } from "@/i18n/server";

import styles from "./not-found.module.css";

export default async function NotFound() {
  const t = await getMessages();
  return (
    <main className={styles.page}>
      <h1 className="text-screen-title">{t.notFound.title}</h1>
      <p className="text-secondary">{t.notFound.body}</p>
      <Link href="/" className={buttonClassName({ fullWidth: true })}>
        {t.notFound.home}
      </Link>
    </main>
  );
}
