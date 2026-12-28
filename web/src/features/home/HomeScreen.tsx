"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useState, useSyncExternalStore } from "react";

import { CardPlaceholders, CardRow, CardRowItem, initialOf } from "@/components/cards";
import { CityPill, ProfileButton, showToast } from "@/components/chrome";
import { Button, LoadFailed } from "@/components/controls";
import { openSheet } from "@/components/sheet";
import { MapCredit } from "@/components/shell";
import { format } from "@/i18n";
import { useMessages } from "@/i18n/client";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import { PLACE_SHEET } from "@/features/place/place";
import { ADD_SPORT_SHEET } from "@/features/profile/sheet-names";
import { useCityName } from "@/features/place/place-api";
import { browserApi } from "@/lib/api/browser";
import { bucharestHour } from "@/lib/dates";
import { setMainSport, useMe } from "@/lib/me";
import type { HomeReference } from "@/lib/reference";
import { must, useLoaded } from "@/lib/use-loaded";
import type { RequestsReference } from "@/features/requests/request";
import { SignUpCards } from "@/features/groups/SignUpCards";
import { useMyRequests } from "@/features/requests/requests-data";
import { ResultsScreen } from "@/features/requests/ResultsScreen";
import { RequestParam } from "@/features/requests/results-url";
import { YourRequests } from "@/features/requests/YourRequests";

import { NextCourt } from "../booking/YourCourts";
import { InboxButton } from "../chat/InboxButton";
import { listLoaded } from "../game/my-status";
import { OpenGameCard } from "../game/OpenGameCard";
import type { OpenGame } from "../games/card";

import { greeting } from "./home";
import styles from "./home.module.css";
import { NextGame } from "./NextGame";
import { SportMenu } from "./SportMenu";
import { WhatsHappening } from "./WhatsHappening";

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
  return useLoaded(query && `${query.cityId}:${query.sportId}`, async () => {
    const { cityId, sportId } = query!;
    const askedAt = performance.now();
    const { data } = await browserApi().GET("/api/v1/open-games", { params: { query: { cityId, sportId } } });
    const { items } = must(data);
    // The list is newer than what the game sheet saw before it was asked for.
    listLoaded(askedAt);
    return items;
  });
}

/** The city, notifications, chats and profile at the top of Home. */
function HomeHeader({ cities }: { cities: Record<string, string> }) {
  const messages = useMessages();
  const router = useRouter();
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;
  const city = useCityName(me?.cityId ?? "cluj", cities);
  return (
    <header className={styles.header}>
      <div className={styles.headerCity}>
        <CityPill
          city={city}
          label={format(messages.place.cityLabel, { city })}
          onClick={me ? () => openSheet(PLACE_SHEET) : undefined}
        />
      </div>
      <div className={styles.headerButtons}>
        <NotificationBell />
        <InboxButton />
        <ProfileButton
          initial={me ? initialOf(me.firstName) : ""}
          photo={me?.avatarUrl}
          label={messages.tabs.profile}
          onClick={() => router.push("/profile")}
        />
      </div>
    </header>
  );
}

export type HomeScreenProps = {
  reference: HomeReference;
  /** What Your requests and a request's results show. */
  requests: RequestsReference;
};

/**
 * Home (screenshots 03-home and 04-sportmenu): the city, chats and profile at the top, the greeting with
 * the main sport menu, Find a match and Organise a game, your open Find a match requests, the open games near
 * you for the main sport, and What's happening.
 *
 * With a request in the URL, `/?request={id}`, Home shows that request's results instead (screenshots
 * 07-searching and 08-results).
 */
export function HomeScreen({ reference, requests: requestsReference }: HomeScreenProps) {
  const messages = useMessages();
  const t = messages.home;
  const hour = useHour();
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;
  const mainSport = me?.mainSport ?? "all";
  const cityId = me?.cityId ?? "cluj";
  const [requestId, setRequestId] = useState<string | null>(null);
  const listed = useMyRequests(me?.id);

  // Signed-out visitors go to Welcome once E2-S9 is built; until then Home shows them no games.
  const loaded = useOpenGames(me ? { cityId, sportId: mainSport } : null);
  const games = meState.status === "failed" ? null : loaded;

  const sportOptions = [{ id: "all", label: t.all, emoji: "" }, ...reference.sports];

  async function chooseSport(sportId: string) {
    if (!(await setMainSport(sportId))) showToast(t.saveFailed);
  }

  // The request in the URL is only known in the browser, so the page itself stays the same for everyone.
  const param = (
    <Suspense fallback={null}>
      <RequestParam onChange={setRequestId} />
    </Suspense>
  );
  const header = <HomeHeader cities={reference.cities} />;

  if (requestId) {
    return (
      <>
        {param}
        <ResultsScreen
          key={requestId}
          requestId={requestId}
          reference={requestsReference}
          cards={reference}
          header={header}
        />
      </>
    );
  }

  return (
    <div className={styles.home}>
      {param}
      {header}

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
        <Button fullWidth onClick={() => openSheet("find")}>
          {t.find}
        </Button>
        <Button variant="dark" fullWidth onClick={() => openSheet("organise")}>
          {t.organise}
        </Button>
      </div>

      {/* A new player has no sport, so nothing can match them yet (COURTAL-197). Not a sign-up step (D3). */}
      {me && me.sports.length === 0 ? (
        <section className={styles.addSport} aria-label={t.addSport}>
          <p className={styles.addSportText}>{t.addSportText}</p>
          <Button variant="fresh" onClick={() => openSheet(ADD_SPORT_SHEET)}>
            {t.addSport}
          </Button>
        </section>
      ) : null}

      <NextGame userId={me?.id} reference={reference} />
      <NextCourt enabled={!!me} />

      {listed === null || (listed && listed.length > 0) ? (
        <YourRequests requests={listed} reference={requestsReference} />
      ) : null}

      {/* Games of your groups that wait for your answer (COURTAL-162) */}
      <SignUpCards reference={reference} enabled={!!me} className={styles.section} inARow />

      <section className={styles.section} aria-labelledby="open-games">
        <div className={styles.sectionHead}>
          <h2 id="open-games" className="text-section-title">
            {t.openGames}
          </h2>
          <Link href="/games" className={styles.seeAll}>
            {t.seeAll}
          </Link>
        </div>
        {games === undefined ? <CardPlaceholders inARow /> : null}
        {games === null ? <LoadFailed className={styles.note} text={t.gamesFailed} /> : null}
        {games && games.length === 0 ? <p className={styles.note}>{t.noGames}</p> : null}
        {games && games.length > 0 ? (
          <CardRow>
            {games.map((game) => (
              <CardRowItem key={game.id}>
                <OpenGameCard game={game} reference={reference} />
              </CardRowItem>
            ))}
          </CardRow>
        ) : null}
      </section>

      <WhatsHappening userId={me?.id} mainSport={mainSport} reference={reference} />

      <MapCredit />
    </div>
  );
}
