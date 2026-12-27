import Link from "next/link";
import { Fragment, type MouseEvent, type ReactNode } from "react";

import styles from "./chrome.module.css";
import { CourtalSymbol } from "./CourtalSymbol";

export type TabId = "home" | "courts" | "games" | "profile";

export type TabBarItem = {
  id: TabId;
  href: string;
  /** "Home", "Courts", "Games", "Profile", in the page's language. */
  label: string;
};

export type TabBarProps = {
  items: TabBarItem[];
  /** The tab of the page being shown. */
  current: TabId;
  /** The bar's name for screen readers, such as "Main". */
  label: string;
  /** Called before the link is followed; call event.preventDefault() to handle the tap yourself. */
  onNavigate?: (id: TabId, event: MouseEvent<HTMLAnchorElement>) => void;
  /**
   * On windows 1024 px wide or more, become the side rail on the left (decision D1 and the COURTAL-39
   * mock-ups). The app shell sets it; test pages leave it off.
   */
  rail?: boolean;
  /** Between the two pairs of tabs, such as the assistant's button. */
  middle?: ReactNode;
};

/** The prototype's tab bar icons, 24 px, drawn in the current text colour. */
const ICONS: Record<TabId, ReactNode> = {
  home: (
    <path
      d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
  ),
  courts: (
    <>
      <rect
        x="3.5"
        y="5"
        width="17"
        height="14"
        rx="2.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <path d="M12 5v14M3.5 12h17" fill="none" stroke="currentColor" strokeWidth="1.9" />
    </>
  ),
  games: (
    <>
      <circle cx="9" cy="8.5" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.9" />
      <path
        d="M2.8 20c.8-3.4 3.2-5.3 6.2-5.3s5.4 1.9 6.2 5.3M16.5 5.5a3 3 0 0 1 0 6M18 14.8c1.8.5 3 1.9 3.4 4.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" strokeWidth="1.9" />
      <path
        d="M4 21c1-4.3 4.1-6.8 8-6.8s7 2.5 8 6.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </>
  ),
};

/**
 * The floating glass tab bar, from the prototype's tabBarSt and tbItem: 64 px high, 18 px from the sides,
 * 22 px from the bottom, radius 32. The current tab has a soft highlight and darker text, and is marked as
 * the current page for screen readers. Pages leave room for it with var(--tab-bar-clearance).
 *
 * As a side rail on desktop it is 84 px wide and 16 px from the window's edges, with the Courtal symbol on
 * top and the same items stacked.
 */
export function TabBar({ items, current, label, onNavigate, rail = false, middle }: TabBarProps) {
  return (
    <nav className={`${styles.tabBar}${rail ? ` ${styles.rail}` : ""}`} aria-label={label}>
      {rail && (
        <span className={styles.railSymbol} aria-hidden="true">
          <CourtalSymbol size={26} />
        </span>
      )}
      {items.map((item, i) => (
        <Fragment key={item.id}>
          {i === items.length / 2 ? middle : null}
          <Link
            href={item.href}
            className={styles.tab}
            aria-current={item.id === current ? "page" : undefined}
            onClick={onNavigate ? (event) => onNavigate(item.id, event) : undefined}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
              {ICONS[item.id]}
            </svg>
            <span className={styles.tabLabel}>{item.label}</span>
          </Link>
        </Fragment>
      ))}
    </nav>
  );
}
