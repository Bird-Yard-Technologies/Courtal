"use client";

import Image from "next/image";

import styles from "./cards.module.css";
import { Pressable, type PressableProps } from "./Pressable";
import { SPORT_IMAGES, type SportId } from "./sport-images";

/**
 * What the card offers you:
 * - join: you can ask to join;
 * - pending: you asked and wait for the organiser;
 * - in: the organiser accepted you;
 * - confirm: a repeating game kept your spot from last time, and you have not confirmed this one yet;
 * - organiser: you organised it (the "Organised by you" card), with the number of join requests.
 */
export type GameCardStatus = "join" | "pending" | "in" | "confirm" | "organiser";

export type GameCardProps = PressableProps & {
  /**
   * The start of the card's name, which only screen readers hear, such as "Football 6v6 at Făget Sport
   * Arena, Wednesday 2 December, 20:30". The spots, level and tag follow it: "..., 9 of 12, Intermediate, Join".
   */
  label: string;
  sport: SportId;
  /** "Football 6v6" */
  title: string;
  venue: string;
  /** Short weekday for the date tile, such as "Wed"; it is shown in capitals. */
  weekday: string;
  /** Day of the month, such as "2". */
  day: string;
  /** "20:30" */
  time: string;
  spotsTaken: number;
  spotsTotal: number;
  /** "3 of 4" */
  spotsLabel: string;
  /** "Intermediate" */
  level: string;
  status: GameCardStatus;
  /**
   * The tag on the right: "Join", "Pending", "You're in", "Confirm", or for your own game "2 requests" or
   * "Every Wed". Leave it out on your own game when nobody has asked yet, and no tag shows.
   */
  statusLabel?: string;
};

const STATUS_CLASS: Record<GameCardStatus, string> = {
  join: styles.join,
  pending: styles.pending,
  in: styles.in,
  // Something for you to do, as Join is.
  confirm: styles.join,
  organiser: styles.organiser,
};

/**
 * The game card from Home, the Games tab and the results, from the prototype's open game cards. The whole card
 * is one link or button; the Join tag is part of it, since both open the game.
 */
export function GameCard({
  label,
  sport,
  title,
  venue,
  weekday,
  day,
  time,
  spotsTaken,
  spotsTotal,
  spotsLabel,
  level,
  status,
  statusLabel,
  href,
  onClick,
}: GameCardProps) {
  // The card is named by its own text, so voice control finds it by what you see ("Join"). The name starts
  // with the label, which only screen readers hear; the title, venue and date tile it repeats are hidden from
  // them. Commas only screen readers hear, and plain spaces, keep the parts apart.
  return (
    <Pressable href={href} onClick={onClick} className={styles.gameCard}>
      <span className={styles.srOnly}>{label},</span>{" "}
      <span className={styles.top} aria-hidden="true">
        <Image className={styles.thumb} src={SPORT_IMAGES[sport]} alt="" sizes="64px" />
        <span className={styles.heading}>
          <span className={styles.title}>{title}</span>
          <span className={styles.venue}>{venue}</span>
        </span>
        <span className={styles.when}>
          <span className={styles.dateTile}>
            <span className={styles.weekday}>{weekday}</span>
            <span className={styles.day}>{day}</span>
          </span>
          <span className={styles.time}>{time}</span>
        </span>
      </span>
      <span className={styles.bottom}>
        <span>
          <span className={styles.spots}>
            <span className={styles.dots} aria-hidden="true">
              {Array.from({ length: spotsTotal }, (_, i) => (
                <span key={i} className={i < spotsTaken ? styles.dotTaken : styles.dot} />
              ))}
            </span>
            <span className={styles.count}>{spotsLabel}</span>
          </span>
          <span className={styles.srOnly}>,</span> <span className={styles.level}>{level}</span>
        </span>
        {statusLabel && <span className={styles.srOnly}>,</span>}{" "}
        {statusLabel && (
          <span className={`${styles.tag} ${STATUS_CLASS[status]}`}>
            {status === "in" && (
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="m5 12.5 4.5 4.5L19 7.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
            {statusLabel}
          </span>
        )}
      </span>
    </Pressable>
  );
}
