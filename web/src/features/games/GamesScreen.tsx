"use client";

import { useEffect, useState } from "react";

import { CardPlaceholders, GameCard } from "@/components/cards";
import { Chip, LoadFailed, SegmentedControl } from "@/components/controls";
import { openSheet } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { format } from "@/i18n/messages";
import { browserApi } from "@/lib/api/browser";
import { addDays, daysFrom, spokenDate } from "@/lib/dates";
import { useLoadVersion } from "@/lib/load-again";
import { useMe } from "@/lib/me";
import type { HomeReference, LevelId } from "@/lib/reference";
import { must, useLoaded } from "@/lib/use-loaded";
import { useToday } from "@/lib/use-today";

import {
  joinedCardContent,
  organisedCardContent,
  organisedLaterCardContent,
  type MyGame,
  type OpenGame,
} from "./card";
import { WaitingFor, YourCourts } from "../booking/YourCourts";
import { GroupsSection } from "../groups/GroupsSection";
import { SignUpCards } from "../groups/SignUpCards";
import styles from "./games.module.css";
import {
  chosenDay,
  dayTitle,
  dotsFor,
  forSport,
  gamesCount,
  joinedGames,
  onDay,
  openForSport,
  organisedLater,
  organisedThisWeek,
  toGiveBack,
  type TimedGame,
} from "./games";
import { setGamesQuery, useGamesQuery, type GamesView } from "./games-query";
import { WeekStrip } from "./WeekStrip";
import { GAME_SHEET } from "../game/GameSheet";
import { useMyGamesVersion } from "../game/my-games";
import { listLoaded } from "../game/my-status";
import { repeatOf } from "../game/series";
import { OpenGameCard } from "../game/OpenGameCard";

/** At most this many pages of open games for one week; 100 games each. */
const MAX_PAGES = 5;

type Loaded<T> = T[] | null | undefined;

/** This week's open games in a city, every sport. `null` when they could not be loaded. */
function useOpenGames(cityId: string | undefined, today: string | null): Loaded<OpenGame> {
  return useLoaded(cityId && today ? `${cityId}:${today}` : null, async () => {
    const askedAt = performance.now();
    const games: OpenGame[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const { data } = await browserApi().GET("/api/v1/open-games", {
        params: {
          query: {
            cityId: cityId!,
            sportId: "all",
            from: today!,
            to: addDays(today!, 6),
            limit: 100,
            cursor,
          },
        },
      });
      const { items, nextCursor } = must(data);
      games.push(...items);
      if (!nextCursor) break;
      cursor = nextCursor;
    }
    listLoaded(askedAt);
    return games;
  });
}

/**
 * What only the game itself has: its level, the days a game without a time could be on, and whether it
 * repeats.
 */
type Details = { levelId: LevelId; candidateDays: string[]; repeats: boolean };

/**
 * The upcoming games you organise, with the details of each. Empty when they could not be loaded: the open
 * games still show.
 */
function useOrganised(signedIn: boolean): { games: MyGame[]; details: Record<string, Details> } {
  // Goes up when a game of yours changes on the organiser sheet: accepted, edited, cancelled.
  const version = useMyGamesVersion() + useLoadVersion();
  const [games, setGames] = useState<MyGame[]>([]);
  const [details, setDetails] = useState<Record<string, Details>>({});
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
              .then(({ data: detail }) =>
                detail
                  ? ([
                      game.id,
                      {
                        levelId: detail.levelId,
                        candidateDays: detail.candidateDays ?? [],
                        repeats: repeatOf(detail) !== null,
                      },
                    ] as const)
                  : null,
              )
              .catch(() => null),
          ),
        );
        if (current) setDetails(Object.fromEntries(found.filter((entry) => entry !== null)));
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [signedIn, version]);
  return { games, details };
}

/** The coming games you are in or asked to join (COURTAL-316). Empty when they could not be loaded. */
function useJoined(signedIn: boolean): MyGame[] {
  const version = useMyGamesVersion() + useLoadVersion();
  const [games, setGames] = useState<MyGame[]>([]);
  useEffect(() => {
    if (!signedIn) return;
    let current = true;
    browserApi()
      .GET("/api/v1/me/games", { params: { query: { role: "joined", limit: 100 } } })
      .then(({ data }) => {
        if (current && data) setGames(joinedGames(data.items));
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [signedIn, version]);
  return games;
}

/**
 * The Games tab (screenshot 14-games): this week's open games near you, as a calendar or a list, filtered by
 * sport, with the games you organise and the ones you joined among them. The view, sport and day are kept in the URL.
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
  const allJoined = useJoined(!!me);

  // The filter starts on the main sport, as the prototype's main sport menu sets it.
  const sport = query.sport ?? me?.mainSport ?? "all";
  const week = today ? daysFrom(today, 7, language) : [];
  const dates = week.map((d) => d.date);
  const day = today ? chosenDay(query.day, dates) : null;
  // Your own games follow the sport filter too.
  const mine = organisedThisWeek(organised.games, dates).filter((game) => forSport(game, sport));
  const candidateDays = Object.fromEntries(
    Object.entries(organised.details).map(([id, detail]) => [id, detail.candidateDays]),
  );
  const later = today
    ? organisedLater(organised.games, candidateDays, today).filter((game) => forSport(game, sport))
    : [];
  const refunds = toGiveBack(organised.games);
  // A game you joined shows once, among yours, also when it is open to everyone.
  const joined = allJoined.filter((game) => forSport(game, sport));
  const joinedIds = new Set(allJoined.map((game) => game.id));
  const joinedTimed = joined.filter((game): game is TimedGame => game.startsAt !== null);
  const forFilter = open ? openForSport(open, sport).filter((game) => !joinedIds.has(game.id)) : [];

  // Your own game opens as the organiser sheet, one you joined as the game sheet.
  const openMine = (game: MyGame) => openSheet(`${GAME_SHEET}:${game.id}`);

  const openCard = (game: OpenGame) => <OpenGameCard game={game} reference={reference} />;
  const mineCard = (game: TimedGame, yourGame: boolean) => (
    <GameCard
      {...organisedCardContent(
        game,
        organised.details[game.id]?.levelId,
        reference,
        messages.gameCard,
        language,
        { yourGame, repeats: organised.details[game.id]?.repeats },
      )}
      onClick={() => openMine(game)}
    />
  );

  const laterCard = (game: MyGame) => (
    <GameCard
      {...organisedLaterCardContent(
        game,
        organised.details[game.id] ?? {},
        today ?? "",
        reference,
        messages.gameCard,
        language,
      )}
      onClick={() => openMine(game)}
    />
  );

  const joinedCard = (game: MyGame) => {
    // The open games also say its level.
    const listed = open?.find((other) => other.id === game.id);
    return listed ? (
      openCard({ ...listed, myStatus: game.myStatus })
    ) : (
      <GameCard
        {...joinedCardContent(game, reference, messages.gameCard, language)}
        onClick={() => openMine(game)}
      />
    );
  };

  const strip = week.map((d) => {
    const openCount = onDay(forFilter, d.date).length;
    const mineCount = onDay(mine, d.date).length + onDay(joinedTimed, d.date).length;
    const mineToday = mineCount > 0;
    const count = openCount + mineCount;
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
  const dayJoined = day ? onDay(joinedTimed, day) : [];
  const dayTotal = dayMine.length + dayJoined.length + dayOpen.length;

  return (
    <div className={styles.page}>
      <h1 className={`text-screen-title ${styles.title}`}>{t.title}</h1>
      <p className={styles.subtitle}>{t.subtitle}</p>

      {/* The courts you booked (COURTAL-276), in both views: above the controls, which are only about games */}
      <YourCourts enabled={!!me} />
      <WaitingFor enabled={!!me} />
      {/* Cancelled after somebody had paid: here until the money is given back (COURTAL-416) */}
      {refunds.length ? (
        <section aria-labelledby="to-give-back">
          <h2 id="to-give-back" className={`text-section-title ${styles.listTitle}`}>
            {messages.gameSheet.toGiveBack}
          </h2>
          <ul className={styles.cards}>
            {refunds.map((game) => (
              <li key={game.id}>
                <GameCard
                  {...(game.startsAt
                    ? organisedCardContent(
                        { ...game, startsAt: game.startsAt },
                        undefined,
                        reference,
                        messages.gameCard,
                        language,
                        { yourGame: false },
                      )
                    : organisedLaterCardContent(
                        game,
                        organised.details[game.id] ?? {},
                        today ?? "",
                        reference,
                        messages.gameCard,
                        language,
                      ))}
                  statusLabel={messages.gameCard.cancelled}
                  onClick={() => openMine(game)}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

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
          {open === undefined && dayTotal === 0 ? <CardPlaceholders /> : null}
          {open === null ? <LoadFailed className={styles.empty} text={t.failed} /> : null}
          {open && dayTotal === 0 ? <p className={styles.empty}>{t.noGamesDay}</p> : null}
          {dayTotal > 0 ? (
            <ul className={styles.cards}>
              {dayMine.map((game) => (
                <li key={game.id}>{mineCard(game, true)}</li>
              ))}
              {dayJoined.map((game) => (
                <li key={game.id}>{joinedCard(game)}</li>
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
          {/* Games of your groups that wait for your answer (COURTAL-162) */}
          <SignUpCards reference={reference} enabled={!!me} listClassName={styles.cards} />
          {mine.length || later.length ? (
            <section aria-labelledby="organised-by-you">
              <h2 id="organised-by-you" className={`text-section-title ${styles.listTitle}`}>
                {t.organisedByYou}
              </h2>
              <ul className={styles.cards}>
                {mine.map((game) => (
                  <li key={game.id}>{mineCard(game, false)}</li>
                ))}
                {later.map((game) => (
                  <li key={game.id}>{laterCard(game)}</li>
                ))}
              </ul>
            </section>
          ) : null}
          {joined.length ? (
            <section aria-labelledby="games-you-joined">
              <h2 id="games-you-joined" className={`text-section-title ${styles.listTitle}`}>
                {t.joined}
              </h2>
              <ul className={styles.cards}>
                {joined.map((game) => (
                  <li key={game.id}>{joinedCard(game)}</li>
                ))}
              </ul>
            </section>
          ) : null}
          <section aria-labelledby="players-needed">
            <h2 id="players-needed" className={`text-section-title ${styles.listTitle}`}>
              {t.playersNeeded}
            </h2>
            {open === undefined ? <CardPlaceholders /> : null}
            {open === null ? <LoadFailed className={styles.note} text={t.failed} /> : null}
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

      {/* Your groups (COURTAL-159), under the games in both views */}
      <GroupsSection
        sports={Object.fromEntries(reference.sports.map((s) => [s.id, s.label]))}
        enabled={!!me}
      />
    </div>
  );
}
