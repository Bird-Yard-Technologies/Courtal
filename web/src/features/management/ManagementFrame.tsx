"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";

import { Wordmark } from "@/components/chrome";
import { useMessages } from "@/i18n/client";

import styles from "./frame.module.css";
import { SignOutButton } from "./SignOutButton";
import { Icon, SmallCard } from "./ui";

type Section = "bookings" | "members" | "settings" | null;

function Menu({ current }: { current: Section }) {
  const t = useMessages();
  return (
    <nav aria-label={t.tabs.label}>
      <Link href="/" aria-current={current === "bookings" ? "page" : undefined}>
        <Icon name="calendar" size={21} />
        {t.management.bookings}
      </Link>
      <Link href="/members" aria-current={current === "members" ? "page" : undefined}>
        <Icon name="member" size={21} />
        {t.members.title}
      </Link>
      <Link href="/settings" aria-current={current === "settings" ? "page" : undefined}>
        <Icon name="settings" size={21} />
        {t.management.settings}
      </Link>
    </nav>
  );
}

/** The menu with the page being shown marked, and nothing marked on the not-found page. */
function PageMenu() {
  // From the folders, not the address, which the proxy changes (src/proxy.ts).
  const segment = useSelectedLayoutSegment();
  const page = segment === "settings" || segment === "members" ? segment : null;
  return <Menu current={segment === null ? "bookings" : page} />;
}

/**
 * The frame around the venue calendar: the menu on the left, or at the bottom of a phone or a tablet held upright
 * (COURTAL-245), and the page next to it. A page is a `Page`,
 * with a `SidePanel` after it when one is open. The venue and the person are empty while they load.
 */
export function ManagementFrame({
  venue,
  person,
  children,
}: {
  /** The venue's name. */
  venue?: string;
  /** The first name of who is signed in. */
  person?: string;
  children: ReactNode;
}) {
  const t = useMessages();
  return (
    <div className={styles.frame}>
      <header className={styles.sidebar}>
        <Wordmark width={118} height={42} label="Courtal" onLight />
        <div className={styles.venue}>
          {venue && <b>{venue}</b>}
          <span>{t.management.title}</span>
        </div>
        {/* An address that matches no page is only known when it is asked for. */}
        <Suspense fallback={<Menu current={null} />}>
          <PageMenu />
        </Suspense>
        {person && <Person name={person} venue={venue} />}
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  );
}

/** Who is signed in. A click opens a small card to sign out. */
function Person({ name, venue }: { name: string; venue?: string }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <button
        type="button"
        className={styles.person}
        aria-haspopup="dialog"
        aria-expanded={!!anchor}
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        <Icon name="person" />
        <span>{name}</span>
      </button>
      {anchor && (
        <SmallCard
          anchor={anchor}
          label={name}
          tone="blocked"
          icon="person"
          band={<b>{name}</b>}
          onClose={() => setAnchor(null)}
        >
          {/* Where the menu has no room for it. */}
          {venue && <p className={styles.where}>{venue}</p>}
          <SignOutButton />
        </SmallCard>
      )}
    </>
  );
}

/** A page's content, next to the menu. Without a title, the page has its own. */
export function Page({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className={styles.page}>
      {title && <h1>{title}</h1>}
      {children}
    </div>
  );
}
