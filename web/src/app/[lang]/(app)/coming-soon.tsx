"use client";

import { Button } from "@/components/controls";
import { openSheet, Sheet } from "@/components/sheet";
import { useMessages } from "@/i18n/client";

import styles from "./tabs.module.css";

/**
 * What a tab shows until its screen is built: the screen's title and a sample sheet, which opens on top of
 * the tab and stays open through a reload. The screen stories replace it. `hero` gives Home's larger
 * headline.
 */
export function ComingSoon({ title, hero = false }: { title: string; hero?: boolean }) {
  const t = useMessages();
  return (
    <div className={styles.page}>
      <h1 className={hero ? "text-hero" : "text-screen-title"}>{title}</h1>
      <p className="text-secondary">{t.comingSoon.body}</p>
      <Button variant="white" fullWidth className={styles.action} onClick={() => openSheet("sample")}>
        {t.comingSoon.openSheet}
      </Button>

      <Sheet name="sample" title={t.comingSoon.sheetTitle} closeLabel={t.sheet.close} height={62}>
        <p className="text-secondary">{t.comingSoon.sheetBody}</p>
      </Sheet>
    </div>
  );
}
