"use client";

import Image from "next/image";

import styles from "./cards.module.css";
import { Pressable, type PressableProps } from "./Pressable";
import { SPORT_IMAGES, type SportId } from "./sport-images";

export type VenueCardProps = PressableProps & {
  /** The sport whose court image the card shows. */
  sport: SportId;
  /** "Terenuri tenis Clujana" */
  name: string;
  /** The sports offered, such as "Tennis and Football". Empty while they are not known. */
  sports: string;
  /** How you book: "Book online", "Online and phone" or "Phone only". */
  booking: string;
};

/**
 * The venue card from the Courts tab: the court image with the booking badge, then the name and the sports.
 * The whole card is one link or button.
 */
export function VenueCard({ sport, name, sports, booking, href, onClick }: VenueCardProps) {
  // The card is named by its own text, in reading order: the venue, its sports, then the booking badge,
  // which is drawn on the photo but comes last in the page. Commas only screen readers hear keep them apart.
  return (
    <Pressable href={href} onClick={onClick} className={styles.venueCard}>
      <span className={styles.venueImage}>
        <Image
          className={styles.venuePhoto}
          src={SPORT_IMAGES[sport]}
          alt=""
          sizes="(min-width: 640px) 600px, 100vw"
        />
      </span>
      <span className={styles.venueText}>
        <span className={styles.venueName}>{name}</span>
        {sports ? (
          <>
            <span className={styles.srOnly}>,</span> <span className={styles.venueSports}>{sports}</span>
          </>
        ) : null}
        <span className={styles.srOnly}>,</span>
      </span>{" "}
      <span className={styles.booking}>{booking}</span>
    </Pressable>
  );
}
