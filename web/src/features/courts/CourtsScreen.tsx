"use client";

import { useId, useState } from "react";

import { CardPlaceholders, VenueCard } from "@/components/cards";
import { showToast } from "@/components/chrome";
import { Button, Chip, LoadFailed } from "@/components/controls";
import { openSheet } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { useMe } from "@/lib/me";
import type { HomeReference } from "@/lib/reference";
import { organiseEntry } from "@/features/organise/preset";
import { useCityName } from "@/features/place/place-api";

import styles from "./courts.module.css";
import {
  bookingBadge,
  creditsOpenStreetMap,
  emptyTitle,
  venueCount,
  venueEntry,
  venueImageSport,
  venueSubline,
} from "./courts";
import { useVenueList } from "./use-venues";

/**
 * The Courts tab (screenshot 12-courts): the venues in your city from the backend, a page at a time, with a
 * search and the sport chips. The nearest come first when you shared your location (COURTAL-141). A card
 * opens the venue sheet.
 */
export function CourtsScreen({ reference }: { reference: HomeReference }) {
  const messages = useMessages();
  const t = messages.courts;
  const language = useLanguage();
  const searchId = useId();
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;

  const [query, setQuery] = useState("");
  const [chosenSport, setChosenSport] = useState<string>();
  // The chips start on the main sport, as the prototype's main sport menu sets them.
  const sport = chosenSport ?? me?.mainSport ?? "all";
  const list = useVenueList(
    me ? { cityId: me.cityId, sportId: sport, q: query, byDistance: !!me.location } : null,
  );
  const venues = meState.status === "failed" ? null : list.venues;
  const [loadingMore, setLoadingMore] = useState(false);

  const labels = Object.fromEntries(reference.sports.map((s) => [s.id, s.label]));
  const cityName = useCityName(me?.cityId, reference.cities);
  const city = me ? cityName : "";
  const shown = venues ?? [];

  async function more() {
    if (loadingMore) return;
    setLoadingMore(true);
    if (!(await list.more())) showToast(t.failed);
    setLoadingMore(false);
  }

  return (
    <div className={styles.page}>
      <h1 className={`text-screen-title ${styles.title}`}>{t.title}</h1>
      <p className={styles.subtitle} aria-live="polite">
        {list.total === undefined ? " " : venueCount(list.total, city, t, language)}
      </p>

      <div className={styles.search} role="search">
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <label htmlFor={searchId} className={styles.srOnly}>
          {t.search}
        </label>
        <input
          id={searchId}
          type="search"
          className={styles.searchInput}
          placeholder={t.search}
          enterKeyHint="done"
          autoComplete="off"
          maxLength={60}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
      </div>

      <div className={styles.chips} role="group" aria-label={t.sport}>
        {[{ id: "all", label: t.all }, ...reference.sports].map((s) => (
          <Chip key={s.id} pressed={s.id === sport} onClick={() => setChosenSport(s.id)}>
            {s.label}
          </Chip>
        ))}
      </div>

      {venues === null ? <LoadFailed className={styles.note} text={t.failed} /> : null}

      {venues === undefined ? <CardPlaceholders kind="venue" /> : null}
      {shown.length ? (
        <ul className={styles.cards} aria-busy={list.busy || undefined}>
          {shown.map((venue) => (
            <li key={venue.id}>
              <VenueCard
                sport={venueImageSport(venue, sport)}
                name={venue.name}
                sports={venueSubline(venue, labels, t, language)}
                booking={bookingBadge(venue, t)}
                onClick={() => openSheet(venueEntry(venue, sport))}
              />
            </li>
          ))}
        </ul>
      ) : null}
      {list.hasMore ? (
        <Button
          variant="white"
          fullWidth
          className={styles.more}
          disabled={loadingMore}
          aria-busy={loadingMore || undefined}
          onClick={() => void more()}
        >
          {t.more}
        </Button>
      ) : null}
      {creditsOpenStreetMap(shown) ? (
        <a
          className={styles.credit}
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          {messages.organise.mapCredit}
        </a>
      ) : null}

      {venues && !shown.length && !list.busy ? (
        <div className={styles.empty}>
          <h2 className={styles.emptyTitle}>{emptyTitle(sport, labels, t, language)}</h2>
          <p className={styles.emptyBody}>{t.emptyBody}</p>
          <Button
            variant="dark"
            className={styles.emptyAction}
            onClick={() =>
              openSheet(organiseEntry({ court: "find_later", sportId: sport === "all" ? undefined : sport }))
            }
          >
            {t.organise}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
