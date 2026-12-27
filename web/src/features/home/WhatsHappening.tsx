"use client";

import { CardRow, CardRowItem } from "@/components/cards";
import { showToast } from "@/components/chrome";
import { Button, LoadFailed, RowButton } from "@/components/controls";
import { useMessages } from "@/i18n/client";

import { OpenGameCard } from "../game/OpenGameCard";
import type { CardReference } from "../games/card";

import { cheerLabel, gamesFor, type FeedItem } from "./feed";
import styles from "./home.module.css";
import { useFeed, useFeedGames } from "./use-feed";

/** One achievement: the badge, who earned it and where, and Cheer with its count. */
function Achievement({ item, onCheer }: { item: FeedItem; onCheer(): void }) {
  const t = useMessages().home;
  const titleId = `feed-${item.id}`;
  return (
    <li className={styles.achievement}>
      <span className={styles.feedMedal} aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24">
          <path
            d={item.badge.iconPath}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <div className={styles.feedText}>
        <p id={titleId} className={styles.feedItemTitle}>
          {item.title}
        </p>
        {item.subtitle ? <p className={styles.feedItemSub}>{item.subtitle}</p> : null}
      </div>
      <RowButton
        pressed={item.cheeredByMe}
        className={styles.cheer}
        aria-describedby={titleId}
        onClick={onCheer}
      >
        {cheerLabel(item.cheers, t)}
      </RowButton>
    </li>
  );
}

/**
 * What's happening, the last section of Home (decision D10): the open games that match your profile in a
 * row, then the achievements, yours and those of the people you played with, each with Cheer. Both follow
 * the main sport. Events and news come later.
 *
 * The section shows once both lists are known, so the row of games does not push the achievements down,
 * and not at all when there is nothing to show.
 */
export function WhatsHappening({
  userId,
  mainSport,
  reference,
}: {
  userId: string | undefined;
  mainSport: string;
  reference: CardReference;
}) {
  const t = useMessages().home;
  const feed = useFeed(userId, mainSport);
  const matching = useFeedGames(userId);
  if (feed.items === undefined || matching === undefined) return null;

  const games = gamesFor(matching ?? [], mainSport);
  const items = feed.items ?? [];
  const failed = feed.items === null;
  if (!failed && items.length === 0 && games.length === 0) return null;

  return (
    <section className={styles.section} aria-labelledby="whats-happening">
      <h2 id="whats-happening" className={`text-section-title ${styles.feedTitle}`}>
        {t.whatsHappening}
      </h2>
      {games.length > 0 ? (
        <CardRow label={t.matchingGames}>
          {games.map((game) => (
            <CardRowItem key={game.id}>
              <OpenGameCard game={game} reference={reference} />
            </CardRowItem>
          ))}
        </CardRow>
      ) : null}
      {failed ? <LoadFailed className={styles.note} text={t.feedFailed} /> : null}
      {items.length > 0 ? (
        <ul className={styles.feed} aria-label={t.achievements}>
          {items.map((item) => (
            <Achievement
              key={item.id}
              item={item}
              onCheer={async () => {
                if (!(await feed.cheer(item))) showToast(t.cheerFailed);
              }}
            />
          ))}
        </ul>
      ) : null}
      {feed.hasMore ? (
        <Button
          variant="dark"
          fullWidth
          className={styles.feedMore}
          disabled={feed.loadingMore}
          aria-busy={feed.loadingMore || undefined}
          onClick={async () => {
            if (!(await feed.more())) showToast(t.feedFailed);
          }}
        >
          {t.feedMore}
        </Button>
      ) : null}
    </section>
  );
}
