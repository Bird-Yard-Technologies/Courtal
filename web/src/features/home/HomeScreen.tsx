"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";

import { initialOf } from "@/components/cards";
import { ChatButton, CityPill, ProfileButton, showToast } from "@/components/chrome";
import { Button } from "@/components/controls";
import { openSheet } from "@/components/sheet";
import { useMessages } from "@/i18n/client";
import { browserApi } from "@/lib/api/browser";
import { bucharestHour } from "@/lib/dates";
import { setMainSport, useMe } from "@/lib/me";
import type { HomeReference } from "@/lib/reference";

import { listLoaded } from "../game/my-status";
import { OpenGameCard } from "../game/OpenGameCard";
import type { OpenGame } from "../games/card";

import { greeting } from "./home";
import styles from "./home.module.css";
import { SportMenu } from "./SportMenu";

const noSubscribe = () => () => {};

/** The hour in Cluj, read in the browser only, so the build never fixes a greeting. */
function useHour(): number | null {
  return useSyncExternalStore(
    noSubscribe,
    () => bucharestHour(),
    () => null,
  );
}

/** The open games for one city and sport. `null` when they could not be loaded. */
function useOpenGames(query: { cityId: string; sportId: string } | null): OpenGame[] | null | undefined {
  const key = query ? `${query.cityId}:${query.sportId}` : "";
  const [loaded, setLoaded] = useState<{ key: string; games: OpenGame[] | null }>();

  useEffect(() => {
    if (!query) return;
    let current = true;
    const askedAt = performance.now();
    browserApi()
      .GET("/api/v1/open-games", { params: { query: { cityId: query.cityId, sportId: query.sportId } } })
      .then(({ data }) => {
        if (!current) return;
        setLoaded({ key, games: data?.items ?? null });
        // The list is newer than what the game sheet saw before it was asked for.
        if (data) listLoaded(askedAt);
      })
      .catch(() => current && setLoaded({ key, games: null }));
    return () => {
      current = false;
    };
    // The key stands for the query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return loaded?.key === key ? loaded.games : undefined;
}

/**
 * Home (screenshots 03-home and 04-sportmenu): the city, chats and profile at the top, the greeting with
 * the main sport menu, Find a match and Organise a game, and the open games near you for the main sport.
 */
export function HomeScreen({ reference }: { reference: HomeReference }) {
  const messages = useMessages();
  const t = messages.home;
  const router = useRouter();
  const hour = useHour();
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;
  const mainSport = me?.mainSport ?? "all";
  const cityId = me?.cityId ?? "cluj";

  // Signed-out visitors go to Welcome once E2-S9 is built; until then Home shows them no games.
  const loaded = useOpenGames(me ? { cityId, sportId: mainSport } : null);
  const games = meState.status === "failed" ? null : loaded;

  const sportOptions = [{ id: "all", label: t.all, emoji: "" }, ...reference.sports];

  // For what opens a screen still being built: the Chats inbox (E5), Find a match (E6-S3) and the game
  // sheet (E4-S7).
  const notYet = () => showToast(messages.comingSoon.body);

  async function chooseSport(sportId: string) {
    if (!(await setMainSport(sportId))) showToast(t.saveFailed);
  }

  return (
    <div className={styles.home}>
      <header className={styles.header}>
        <CityPill city={reference.cities[cityId] ?? reference.cities.cluj} />
        <div className={styles.headerButtons}>
          {/* The Chats inbox comes with the group chat (E5), and its unread badge with it. */}
          <ChatButton label={t.chats} unread={0} onClick={notYet} />
          <ProfileButton
            initial={me ? initialOf(me.firstName) : ""}
            label={messages.tabs.profile}
            onClick={() => router.push("/profile")}
          />
        </div>
      </header>

      <div className={styles.greetingRow}>
        <p className={styles.greeting}>{hour === null ? "" : greeting(hour, me?.firstName, t)}</p>
        {me ? (
          <SportMenu
            value={mainSport}
            options={sportOptions}
            allLabel={t.allSports}
            title={t.mainSport}
            onChange={chooseSport}
          />
        ) : null}
      </div>
      <h1 className={`text-hero ${styles.title}`}>{t.title}</h1>
      <div className={styles.actions}>
        {/* Find a match opens its sheet once E6-S3 builds it. */}
        <Button fullWidth onClick={notYet}>
          {t.find}
        </Button>
        <Button variant="dark" fullWidth onClick={() => openSheet("organise")}>
          {t.organise}
        </Button>
      </div>

      {/* Your requests (E6-S4) and What's happening (E10) come here. */}

      <section className={styles.section} aria-labelledby="open-games">
        <div className={styles.sectionHead}>
          <h2 id="open-games" className="text-section-title">
            {t.openGames}
          </h2>
          <Link href="/games" className={styles.seeAll}>
            {t.seeAll}
          </Link>
        </div>
        {games === null ? <p className={styles.note}>{t.gamesFailed}</p> : null}
        {games && games.length === 0 ? <p className={styles.note}>{t.noGames}</p> : null}
        {games && games.length > 0 ? (
          <ul className={styles.carousel}>
            {games.map((game) => (
              <li key={game.id} className={styles.slide}>
                <OpenGameCard game={game} reference={reference} />
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
