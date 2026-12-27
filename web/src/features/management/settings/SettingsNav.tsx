"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { Suspense } from "react";

import { useMessages } from "@/i18n/client";

import styles from "./settings.module.css";

/** The parts of Settings, above each of them. */
export function SettingsNav() {
  return (
    <Suspense fallback={<Tabs current={undefined} />}>
      <Shown />
    </Suspense>
  );
}

function Shown() {
  // From the folders, not the address, which the proxy changes (src/proxy.ts).
  return <Tabs current={useSelectedLayoutSegment()} />;
}

function Tabs({ current }: { current: string | null | undefined }) {
  const messages = useMessages();
  const t = messages.venueSettings;
  const tabs = [
    { segment: null, label: t.courts },
    { segment: "prices", label: t.prices },
    { segment: "hours", label: t.hours },
    { segment: "players", label: t.forPlayers },
  ];
  return (
    <nav aria-label={messages.management.settings} className={styles.tabs}>
      {tabs.map(({ segment, label }) => (
        <Link
          key={segment}
          href={segment ? `/settings/${segment}` : "/settings"}
          aria-current={segment === current ? "page" : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
