import styles from "./chrome.module.css";

/** The Courtal symbol on Abyss, as in the city pill on Home. */
function Symbol() {
  return (
    <span className={styles.citySymbol} aria-hidden="true">
      <svg width="19" height="19" viewBox="0 0 100 100">
        <path
          d="M76 16H42C27 16 17 26 17 41v18c0 15 10 25 25 25h34"
          fill="none"
          stroke="var(--color-green)"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <circle cx="58" cy="50" r="18" fill="var(--color-white)" />
        <circle cx="58" cy="50" r="11" fill="var(--color-green)" />
      </svg>
    </span>
  );
}

/** The glass pill at the top left of Home with the Courtal symbol and the city ("Cluj-Napoca"). */
export function CityPill({ city }: { city: string }) {
  return (
    <div className={styles.cityPill}>
      <Symbol />
      <span className={styles.cityName}>{city}</span>
    </div>
  );
}

export type ChatButtonProps = {
  /** The full name for screen readers, with the unread count: "Chats, 1 unread". */
  label: string;
  /** Chats with unread messages. The badge shows from 1. */
  unread: number;
  onClick: () => void;
};

/** The round glass chat button on Home, with a green badge for unread chats. */
export function ChatButton({ label, unread, onClick }: ChatButtonProps) {
  return (
    <button type="button" className={styles.roundButton} aria-label={label} onClick={onClick}>
      <span className={styles.round}>
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 4c4.7 0 8.5 3.1 8.5 7s-3.8 7-8.5 7c-1 0-2-.1-2.9-.4L4.5 19.5l1.2-3.6C4.3 14.6 3.5 12.9 3.5 11c0-3.9 3.8-7 8.5-7z"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
        {unread > 0 && (
          <span className={styles.badge} aria-hidden="true">
            {unread}
          </span>
        )}
      </span>
    </button>
  );
}

export type ProfileButtonProps = {
  /** The user's initial. */
  initial: string;
  /** "Profile", in the page's language. */
  label: string;
  onClick: () => void;
};

/** The round glass button on Home with the user's initial, which opens Profile. */
export function ProfileButton({ initial, label, onClick }: ProfileButtonProps) {
  return (
    <button type="button" className={styles.roundButton} aria-label={label} onClick={onClick}>
      <span className={`${styles.round} ${styles.initial}`} aria-hidden="true">
        {initial}
      </span>
    </button>
  );
}
