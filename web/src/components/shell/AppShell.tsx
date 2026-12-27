"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";

import { TabBar, Toaster, type TabId } from "@/components/chrome";
import { useMessages } from "@/i18n/client";

import styles from "./shell.module.css";

/** The four tabs and their addresses. Home is the site's front page. */
export const TABS: readonly { id: TabId; href: string }[] = [
  { id: "home", href: "/" },
  { id: "courts", href: "/courts" },
  { id: "games", href: "/games" },
  { id: "profile", href: "/profile" },
];

/** The tab of an address's first segment: null for Home, "courts" for /courts and so on. */
export function tabOf(segment: string | null): TabId {
  return TABS.find((tab) => tab.href === `/${segment ?? ""}`)?.id ?? "home";
}

/**
 * The frame around the four tabs: the page in a column with the tab bar under it on phones, and on
 * desktop (decision D1) a centred 640 px column with the side rail on the left. Sheets open on top of the
 * page through their URL, so a reload keeps both the tab and the open sheets.
 */
export function AppShell({ children, assistant }: { children: ReactNode; assistant?: ReactNode }) {
  const t = useMessages();
  const current = tabOf(useSelectedLayoutSegment());

  return (
    <div className={styles.shell}>
      <main className={styles.column}>{children}</main>
      <TabBar
        rail
        middle={assistant}
        label={t.tabs.label}
        current={current}
        items={TABS.map((tab) => ({ ...tab, label: t.tabs[tab.id] }))}
      />
      <Toaster />
    </div>
  );
}
