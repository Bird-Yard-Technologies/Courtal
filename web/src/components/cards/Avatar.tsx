import styles from "./avatar.module.css";
import { Photo } from "./Photo";

/**
 * - player: another player, Fresh with an Abyss letter;
 * - you: Abyss with a green letter;
 * - organiser: green with an Abyss letter.
 */
export type AvatarTone = "player" | "you" | "organiser";

/**
 * The prototype's sizes: 32 px (cost split), 36 px (player and request rows), 68 px (Profile); and 120 px for
 * looking at your own photo.
 */
export type AvatarSize = "small" | "medium" | "large" | "huge";

export type AvatarProps = {
  /** The player's first name; the avatar shows its first letter. */
  name: string;
  /** Their photo's address (`avatarUrl`), where the API sends one. The initial shows without it. */
  photo?: string | null;
  tone?: AvatarTone;
  size?: AvatarSize;
  /**
   * A name for screen readers. Leave it out when the name is written next to the avatar, as in every row
   * of the prototype: the avatar is then hidden from screen readers.
   */
  label?: string;
};

/** The first letter of a name, in capitals ("ștefan" gives "Ș"). */
export function initialOf(name: string): string {
  // As people see it: an emoji is often several characters, which older browsers cannot tell.
  const letters =
    "Segmenter" in Intl
      ? Array.from(new Intl.Segmenter("ro").segment(name.trim()), (one) => one.segment)
      : Array.from(name.trim());
  return (letters[0] ?? "").toLocaleUpperCase("ro");
}

/** A round avatar with the player's photo, or their initial. */
export function Avatar({ name, photo, tone = "player", size = "medium", label }: AvatarProps) {
  return (
    <span
      className={`${styles.avatar} ${styles[size]} ${styles[tone]}`}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {initialOf(name)}
      <Photo address={photo} />
    </span>
  );
}
