import { MapBackground } from "@/components/shell";
import { getMessages } from "@/i18n/server";

import { ComingSoon } from "./coming-soon";
import styles from "./tabs.module.css";

export default async function HomePage() {
  const t = await getMessages();
  return (
    <>
      <MapBackground tone="light" />
      <div className={styles.home}>
        <ComingSoon title={t.home.title} hero organise />
      </div>
    </>
  );
}
