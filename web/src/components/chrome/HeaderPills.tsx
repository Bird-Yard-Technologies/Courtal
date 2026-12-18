import { Photo } from "../cards/Photo";
import styles from "./chrome.module.css";
import { CourtalSymbol } from "./CourtalSymbol";

/** The Courtal symbol on Abyss, as in the city pill on Home. */
function Symbol() {
  return (
    <span className={styles.citySymbol} aria-hidden="true">
      <CourtalSymbol size={19} />
    </span>
  );
}

/** The glass pill at the top left of Home with the Courtal symbol and the city ("Cluj-Napoca"). */
export function CityPill({ city, label, onClick }: { city: string; label?: string; onClick?: () => void }) {
  const pill = (
    <div className={styles.cityPill}>
      <Symbol />
      <span className={styles.cityName}>{city}</span>
    </div>
  );
  if (!onClick) return pill;
  // A tap changes the place (COURTAL-140); the button is 44 px high around the 40 px pill.
  return (
    <button type="button" className={styles.cityButton} aria-label={label} onClick={onClick}>
      {pill}
    </button>
  );
}

type BadgeButtonProps = {
  /** The full name for screen readers, with the unread count: "Chats, 1 unread". */
  label: string;
  /** How many are unread. The badge shows from 1. */
  unread: number;
  onClick: () => void;
};

export type ChatButtonProps = BadgeButtonProps;
export type BellButtonProps = BadgeButtonProps;

/** The round glass chat button on Home, with a green badge for unread chats. */
export function ChatButton(props: ChatButtonProps) {
  return (
    <BadgeButton
      {...props}
      icon="M12 4c4.7 0 8.5 3.1 8.5 7s-3.8 7-8.5 7c-1 0-2-.1-2.9-.4L4.5 19.5l1.2-3.6C4.3 14.6 3.5 12.9 3.5 11c0-3.9 3.8-7 8.5-7z"
    />
  );
}

/** The round glass bell on Home, next to the chat button, with a green badge for new notifications (D29, Q4). */
export function BellButton(props: BellButtonProps) {
  return (
    <BadgeButton
      {...props}
      icon="M6 10a6 6 0 0 1 12 0c0 4.5 2 6 2 6H4s2-1.5 2-6zM10 19.5a2.2 2.2 0 0 0 4 0"
    />
  );
}

function BadgeButton({ label, unread, onClick, icon }: BadgeButtonProps & { icon: string }) {
  return (
    <button type="button" className={styles.roundButton} aria-label={label} onClick={onClick}>
      <span className={styles.round}>
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d={icon}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {unread > 0 && (
          <span className={styles.badge} aria-hidden="true">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </span>
    </button>
  );
}

export type ProfileButtonProps = {
  /** The user's initial. */
  initial: string;
  /** The user's photo, over the initial. */
  photo?: string | null;
  /** "Profile", in the page's language. */
  label: string;
  onClick: () => void;
};

/** The round glass button on Home with the user's photo or initial, which opens Profile. */
export function ProfileButton({ initial, photo, label, onClick }: ProfileButtonProps) {
  return (
    <button type="button" className={styles.roundButton} aria-label={label} onClick={onClick}>
      <span className={`${styles.round} ${styles.initial}`} aria-hidden="true">
        {initial}
        <Photo address={photo} />
      </span>
    </button>
  );
}
