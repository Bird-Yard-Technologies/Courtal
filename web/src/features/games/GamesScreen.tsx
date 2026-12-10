"use client";

import { useEffect, useState } from "react";

import { GameCard } from "@/components/cards";
import { showToast } from "@/components/chrome";
import { Chip, SegmentedControl } from "@/components/controls";
import { useLanguage, useMessages } from "@/i18n/client";
import { format } from "@/i18n/messages";
import { browserApi } from "@/lib/api/browser";
import { addDays, daysFrom, spokenDate } from "@/lib/dates";
import { useMe } from "@/lib/me";
import type { HomeReference, LevelId } from "@/lib/reference";
import { useToday } from "@/lib/use-today";

import { cardContent, organisedCardContent, type MyGame, type OpenGame } from "./card";
import styles from "./games.module.css";
import {
  chosenDay,
  dayTitle,
  dotsFor,
  gamesCount,
  onDay,
  openForSport,
  organisedThisWeek,
  type TimedGame,
} from "./games";
import { setGamesQuery, useGamesQuery, type GamesView } from "./games-query";
import { WeekStrip } from "./WeekStrip";

/** At most this many pages of open games for one week; 100 games each. */
const MAX_PAGES = 5;

type Loaded<T> = T[] | null | undefined;

/** This week's open games in a city, every sport. `null` when they could not be loaded. */
function useOpenGames(cityId: string | undefined, today: string | null): Loaded<OpenGame> {
  const key = cityId && today ? `${cityId}:${today}` : "";
  const [loaded, setLoaded] = useState<{ key: string; games: OpenGame[] | null }>();
  useEffect(() => {
    if (!cityId || !today) return;
    let current = true;
    (async () => {
      const games: OpenGame[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const { data } = await browserApi().GET("/api/v1/open-games", {
          params: {
            query: { cityId, sportId: "all", from: today, to: addDays(today, 6), limit: 100, cursor },
          },
        });
        if (!data) throw new Error("not loaded");
        games.push(...data.items);
        if (!data.nextCursor) break;
        cursor = data.nextCursor;
      }
      return games;
    })()
      .then((games) => current && setLoaded({ key, games }))
      .catch(() => current && setLoaded({ key, games: null }));
    return () => {
      current = false;
    };
    // The key stands for the city and the day.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return loaded?.key === key ? loaded.games : undefined;
}

/**
 * The upcoming games you organise, with the level of each, which only the game itself has. Empty when they
 * could not be loaded: the open games still show.
 */
function useOrganised(signedIn: boolean): { games: MyGame[]; levels: Record<string, LevelId> } {
  const [games, setGames] = useState<MyGame[]>([]);
  const [levels, setLevels] = useState<Record<string, LevelId>>({});
  useEffect(() => {
    if (!signedIn) return;
    let current = true;
    const api = browserApi();
    api
      .GET("/api/v1/me/games", { params: { query: { role: "organised", limit: 100 } } })
      .then(async ({ data }) => {
        if (!current || !data) return;
        setGames(data.items);
        const found = await Promise.all(
          data.items.map((game) =>
            api
              .GET("/api/v1/games/{gameId}", { params: { path: { gameId: game.id } } })
              .then(({ data: detail }) => (detail ? ([game.id, detail.levelId] as const) : null))
              .catch(() => null),
          ),
        );
        if (current) setLevels(Object.fromEntries(found.filter((entry) => entry !== null)));
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [signedIn]);
  return { games, levels };
}

/**
 * The Games tab (screenshot 14-games): this week's open games near you, as a calendar or a list, filtered by
 * sport, with the games you organise among them. The view, sport and day are kept in the URL.
 */
export function GamesScreen({ reference }: { reference: HomeReference }) {
  const messages = useMessages();
  const t = messages.games;
  const language = useLanguage();
  const today = useToday();
  const query = useGamesQuery();
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;

  const loaded = useOpenGames(me?.cityId, today);
  const open = meState.status === "failed" ? null : loaded;
  const organised = useOrganised(!!me);

  // The filter starts on the main sport, as the prototype's main sport menu sets it.
  const sport = query.sport ?? me?.mainSport ?? "all";
  const week = today ? daysFrom(today, 7, language) : [];
  const dates = week.map((d) => d.date);
  const day = today ? chosenDay(query.day, dates) : null;
  const mine = organisedThisWeek(organised.games, dates);
  const forFilter = open ? openForSport(open, sport) : [];

  // For what opens a sheet still being built: the game sheet (E4-S7) and the organiser sheet (E4-S8).
  const notYet = () => showToast(messages.comingSoon.body);

  const openCard = (game: OpenGame) => (
    <GameCard {...cardContent(game, reference, messages.gameCard, language)} onClick={notYet} />
  );
  const mineCard = (game: TimedGame, yourGame: boolean) => (
    <GameCard
      {...organisedCardContent(game, organised.levels[game.id], reference, messages.gameCard, language, {
        yourGame,
      })}
      onClick={notYet}
    />
  );

  const strip = week.map((d) => {
    const openCount = onDay(forFilter, d.date).length;
    const mineToday = onDay(mine, d.date).length > 0;
    const count = openCount + onDay(mine, d.date).length;
    return {
      date: d.date,
      initial: d.initial,
      day: d.day,
      label: format(t.dayLabel, {
        date: spokenDate(d.date, language),
        count: count ? gamesCount(count, t, language) : t.noGames,
      }),
      dots: dotsFor(openCount, mineToday),
    };
  });

  const dayMine = day ? onDay(mine, day) : [];
  const dayOpen = day ? onDay(forFilter, day) : [];
  const dayTotal = dayMine.length + dayOpen.length;

  return (
    <div className={styles.page}>
      <h1 className={`text-screen-title ${styles.title}`}>{t.title}</h1>
      <p className={styles.subtitle}>{t.subtitle}</p>

      <SegmentedControl<GamesView>
        className={styles.views}
        label={t.view}
        value={query.view}
        onChange={(view) => setGamesQuery({ view })}
        options={[
          { value: "list", label: t.list },
          { value: "calendar", label: t.calendar },
        ]}
      />

      <div className={styles.chips} role="group" aria-label={t.sport}>
        {[{ id: "all", label: t.all }, ...reference.sports].map((s) => (
          <Chip key={s.id} pressed={s.id === sport} onClick={() => setGamesQuery({ sport: s.id })}>
            {s.label}
          </Chip>
        ))}
      </div>

      {query.view === "calendar" && today && day ? (
        <>
          <WeekStrip
            days={strip}
            today={today}
            value={day}
            label={t.days}
            onChange={(date) => setGamesQuery({ day: date })}
          />
          <div className={styles.dayHead}>
            <h2 className={styles.dayTitle}>{dayTitle(day, today, t, language)}</h2>
            {dayTotal ? <span className={styles.dayCount}>{gamesCount(dayTotal, t, language)}</span> : null}
          </div>
          {open === null ? <p className={styles.empty}>{t.failed}</p> : null}
          {open && dayTotal === 0 ? <p className={styles.empty}>{t.noGamesDay}</p> : null}
          {dayTotal > 0 ? (
            <ul className={styles.cards}>
              {dayMine.map((game) => (
                <li key={game.id}>{mineCard(game, true)}</li>
              ))}
              {dayOpen.map((game) => (
                <li key={game.id}>{openCard(game)}</li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}

      {query.view === "list" ? (
        <>
          {mine.length ? (
            <section aria-labelledby="organised-by-you">
              <h2 id="organised-by-you" className={`text-section-title ${styles.listTitle}`}>
                {t.organisedByYou}
              </h2>
              <ul className={styles.cards}>
                {mine.map((game) => (
                  <li key={game.id}>{mineCard(game, false)}</li>
                ))}
              </ul>
            </section>
          ) : null}
          <section aria-labelledby="players-needed">
            <h2 id="players-needed" className={`text-section-title ${styles.listTitle}`}>
              {t.playersNeeded}
            </h2>
            {open === null ? <p className={styles.note}>{t.failed}</p> : null}
            {open && forFilter.length === 0 ? <p className={styles.note}>{t.noGamesWeek}</p> : null}
            {forFilter.length ? (
              <ul className={styles.cards}>
                {forFilter.map((game) => (
                  <li key={game.id}>{openCard(game)}</li>
                ))}
              </ul>
            ) : null}
          </section>
        </>
      ) : null}
    </div>
  );
}
