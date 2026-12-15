"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { ConfirmDialog, CourtalSymbol, showToast } from "@/components/chrome";
import { Button } from "@/components/controls";
import { openSheet, parseEntry, useSheetStack } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { format } from "@/i18n/messages";
import { browserApi } from "@/lib/api/browser";
import { useMe } from "@/lib/me";
import type { TimeWindowId } from "@/lib/reference";
import { useToday } from "@/lib/use-today";

import clujLight from "@/components/shell/images/cluj-light.svg";

import { OpenGameCard } from "../game/OpenGameCard";
import { useCityName } from "../place/place-api";
import type { CardReference } from "../games/card";

import { FilterBar, type Filter } from "./FilterBar";
import {
  dayChoiceOf,
  dayChoices,
  daysLabel,
  organiseFromRequest,
  resultsTitle,
  summary,
  timeLabel,
  withFilter,
  type FilterChange,
  type Match,
  type MatchRequest,
  type RequestsReference,
} from "./request";
import {
  cancelRequest,
  dropRequest,
  keepRequest,
  reloadMyRequests,
  saveRequest,
  useMyRequests,
  useSearching,
} from "./requests-data";
import styles from "./requests.module.css";

/** The sheets this screen opens: the level survey, and Find a match on the request. */
const LEVEL_SHEET = "level";
const FIND_SHEET = "find";

type Loaded = {
  /** The request and its version these matches are for. */
  key: string;
  items: Match[];
  nextCursor: string | null;
  failed: boolean;
};

/**
 * The games that fit a request. They load again when the request changes, and the list that was there
 * stays on screen meanwhile.
 */
function useMatches(request: MatchRequest | undefined, reloads: number) {
  const key = request ? `${request.id}:${request.updatedAt}:${reloads}` : null;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const latest = useRef(request);
  useEffect(() => {
    latest.current = request;
  });

  useEffect(() => {
    if (!key) return;
    const requestId = key.slice(0, key.indexOf(":"));
    let stale = false;
    browserApi()
      .GET("/api/v1/me/match-requests/{requestId}/matches", { params: { path: { requestId } } })
      .then(({ data, response }) => {
        if (stale) return;
        if (!data) {
          // Cancelled or gone since it was listed.
          if (response.status === 404) dropRequest(requestId);
          setLoaded((was) => ({ key, items: was?.items ?? [], nextCursor: null, failed: true }));
          return;
        }
        if (data.requestStatus !== "open") {
          dropRequest(requestId);
          return;
        }
        setLoaded({ key, items: data.items, nextCursor: data.nextCursor ?? null, failed: false });
        // Home's count follows what the results show.
        const current = latest.current;
        if (current && !data.nextCursor && current.matchCount !== data.items.length) {
          keepRequest({ ...current, matchCount: data.items.length });
        }
      })
      .catch(() => {
        if (!stale) setLoaded((was) => ({ key, items: was?.items ?? [], nextCursor: null, failed: true }));
      });
    return () => {
      stale = true;
    };
  }, [key]);

  async function more() {
    if (!loaded || loaded.key !== key || !loaded.nextCursor || loadingMore) return;
    const requestId = loaded.key.slice(0, loaded.key.indexOf(":"));
    setLoadingMore(true);
    try {
      const { data } = await browserApi().GET("/api/v1/me/match-requests/{requestId}/matches", {
        params: { path: { requestId }, query: { cursor: loaded.nextCursor } },
      });
      if (!data) return false;
      setLoaded((was) =>
        was?.key === loaded.key
          ? { ...was, items: [...was.items, ...data.items], nextCursor: data.nextCursor ?? null }
          : was,
      );
      return true;
    } catch {
      return false;
    } finally {
      setLoadingMore(false);
    }
  }

  return { loaded, fresh: loaded !== null && loaded.key === key, loadingMore, more };
}

/** The pulsing Courtal symbol over the map (screenshot 07-searching). It stays still with Reduce Motion. */
function Pulse() {
  return (
    <div className={styles.pulse} aria-hidden="true">
      <span className={styles.ring} />
      <span className={`${styles.ring} ${styles.ringLate}`} />
      <span className={styles.shadow} />
      <span className={styles.symbol}>
        <CourtalSymbol size={62} />
      </span>
    </div>
  );
}

/** One screen of the Cluj map, over Home's shorter one. It is decoration, so screen readers skip it. */
function ResultsMap({ searching = false }: { searching?: boolean }) {
  return (
    <div className={searching ? `${styles.map} ${styles.mapSearching}` : styles.map} aria-hidden="true">
      <Image src={clujLight} alt="" unoptimized />
    </div>
  );
}

export type ResultsScreenProps = {
  requestId: string;
  reference: RequestsReference;
  /** What the game cards need: level names and short weekdays. */
  cards: CardReference;
  /** Home's header, which stays while the search runs. */
  header: ReactNode;
};

/**
 * A Find a match request's results on Home (screenshots 07-searching and 08-results). Right after the
 * request is sent or saved, "Finding your match" shows over the map; then the games that fit, the
 * dropdowns that change the request in place, and Cancel request. With no game that fits, it says the
 * request stays open and offers to organise the game.
 */
export function ResultsScreen({ requestId, reference, cards, header }: ResultsScreenProps) {
  const messages = useMessages();
  const t = messages.requests;
  const language = useLanguage();
  const router = useRouter();
  const today = useToday();
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;
  const listed = useMyRequests(me?.id);
  const requests = meState.status === "failed" ? null : listed;
  const request = requests?.find((one) => one.id === requestId);
  // "Where" offers the request's city and the player's own (decision D5: no list of cities to pick from).
  const seedCities = useMemo(
    () => Object.fromEntries(reference.cities.map((c) => [c.id, c.label])),
    [reference],
  );
  const requestCity = useCityName(request?.cityId, seedCities);
  const myCity = useCityName(me?.cityId, seedCities);

  const [reloads, setReloads] = useState(0);
  const { loaded, fresh, loadingMore, more } = useMatches(request, reloads);
  const justSent = useSearching(requestId);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  // The top of the screen, wherever Home was scrolled to.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // After the level survey the request matches on the new level: load it and its games again.
  const levelOpen = useSheetStack().some((entry) => parseEntry(entry).name === LEVEL_SHEET);
  const levelWasOpen = useRef(false);
  useEffect(() => {
    if (levelWasOpen.current && !levelOpen) {
      reloadMyRequests();
      setReloads((n) => n + 1);
    }
    levelWasOpen.current = levelOpen;
  }, [levelOpen]);

  if (requests === null) {
    return (
      <div className={styles.results}>
        {header}
        <div className={styles.message}>
          <p>{t.loadFailed}</p>
          <Button variant="dark" onClick={reloadMyRequests}>
            {t.tryAgain}
          </Button>
        </div>
      </div>
    );
  }

  // The request is on its way, or its first games are: the search shows if it was just sent, else nothing yet.
  const waiting = requests === undefined || (request !== undefined && loaded === null);
  // Cancelled here a moment ago: Home is on its way, so nothing is said about it.
  if (!request && cancelling) return <div className={styles.results} />;
  if (!request && !waiting) {
    return (
      <div className={styles.results}>
        {header}
        <div className={styles.message}>
          <p>{t.gone}</p>
          <Link href="/" replace className={styles.textLink}>
            {messages.tabs.home}
          </Link>
        </div>
      </div>
    );
  }

  if (justSent || waiting || !request || !loaded) {
    return (
      <div className={styles.searching} aria-busy={!justSent || undefined}>
        <ResultsMap searching />
        {header}
        {justSent ? (
          <div className={styles.searchingBody}>
            <Pulse />
            <div className={styles.findingCard} role="status">
              <h1 className={styles.findingTitle}>{t.finding}</h1>
              {request ? (
                <p className={styles.findingText}>{summary(request, reference, t, language)}</p>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  const count = loaded.nextCursor ? Math.max(request.matchCount, loaded.items.length) : loaded.items.length;
  const sport = reference.sports.find((s) => s.id === request.sportId);

  async function change(next: FilterChange) {
    if (!request || !today || saving) return;
    setSaving(true);
    const saved = await saveRequest(request.id, withFilter(request, next, today));
    setSaving(false);
    if (saved === "gone") showToast(t.gone);
    else if (!saved) showToast(t.saveFailed);
  }

  function pick(filterId: string, optionId: string) {
    if (!today) return;
    if (filterId === "sport") void change({ type: "sport", sportId: optionId });
    else if (filterId === "city") void change({ type: "city", cityId: optionId });
    else if (filterId === "time") void change({ type: "time", windowId: optionId as TimeWindowId });
    else if (filterId === "days") {
      const days = dayChoices(today).find((choice) => choice.id === optionId)?.days;
      if (days?.length) void change({ type: "days", days });
    }
  }

  async function cancel() {
    if (!request || cancelling) return;
    setCancelling(true);
    const done = await cancelRequest(request.id);
    if (done) {
      showToast(t.cancelled);
      // Home takes the results' place: there is nothing left to come back to.
      router.replace("/");
    } else {
      setCancelling(false);
      showToast(t.cancelFailed);
    }
  }

  const dayChoice = today ? dayChoiceOf(request, today) : null;
  const anyTime = !request.perDay && request.timeWindowIds.includes("anytime");
  const filters: Filter[] = today
    ? [
        {
          id: "sport",
          title: t.filters.sport,
          label: sport?.label ?? request.sportId,
          options: reference.sports.map((s) => ({ id: s.id, label: s.label, on: s.id === request.sportId })),
        },
        {
          id: "days",
          title: t.filters.days,
          label: daysLabel(request, today, reference, t),
          options: dayChoices(today).map((choice) => ({
            id: choice.id,
            label: t.days[choice.id],
            on: choice.id === dayChoice,
          })),
          action: { label: t.chooseDays, run: () => openSheet(`${FIND_SHEET}:${request.id}`) },
        },
        {
          id: "time",
          title: t.filters.time,
          label: timeLabel(request, reference, t),
          options: reference.timeWindows.map((w) => ({
            id: w.id,
            label:
              w.id === "anytime" ? t.anyTimeLabel : format(t.timeOption, { label: w.label, hours: w.hours }),
            on:
              w.id === "anytime"
                ? anyTime
                : !request.perDay && !anyTime && request.timeWindowIds.includes(w.id),
          })),
        },
        {
          id: "city",
          title: t.filters.city,
          label: requestCity,
          options: [
            { id: request.cityId, label: requestCity, on: true },
            ...(me && me.cityId !== request.cityId ? [{ id: me.cityId, label: myCity, on: false }] : []),
          ],
        },
      ]
    : [];

  const busy = saving || !fresh;

  return (
    <div className={styles.results}>
      <ResultsMap />
      <div className={styles.resultsHead}>
        <h1 className={`text-screen-title ${styles.resultsTitle}`} aria-live="polite">
          {resultsTitle(count, t, language)}
        </h1>
        <span className={styles.openPill}>
          <span className={styles.openDot} aria-hidden="true" />
          {t.requestOpen}
        </span>
      </div>

      <FilterBar filters={filters} disabled={saving} onPick={pick} />

      {request.level === null ? (
        <p className={styles.beginnerNote}>
          {format(messages.findMatch.beginnerOnly, {
            level: reference.beginner,
            sport: (sport?.label ?? request.sportId).toLocaleLowerCase(language),
          })}{" "}
          <button
            type="button"
            className={styles.textLink}
            onClick={() => openSheet(`${LEVEL_SHEET}:${request.sportId}`)}
          >
            {messages.findMatch.takeSurvey}
          </button>
        </p>
      ) : null}

      {loaded.failed ? (
        <div className={styles.message}>
          <p>{t.matchesFailed}</p>
          <Button variant="dark" onClick={() => setReloads((n) => n + 1)}>
            {t.tryAgain}
          </Button>
        </div>
      ) : loaded.items.length > 0 ? (
        <>
          <ul className={styles.matches} aria-label={t.matches} aria-busy={busy || undefined}>
            {loaded.items.map((match) => (
              <li key={match.game.id}>
                <OpenGameCard game={match.game} reference={cards} />
              </li>
            ))}
          </ul>
          {loaded.nextCursor ? (
            <Button
              variant="dark"
              fullWidth
              className={styles.more}
              disabled={loadingMore}
              aria-busy={loadingMore || undefined}
              onClick={async () => {
                if ((await more()) === false) showToast(t.matchesFailed);
              }}
            >
              {t.more}
            </Button>
          ) : null}
        </>
      ) : (
        <div className={styles.empty} aria-busy={busy || undefined}>
          <h2 className={styles.emptyTitle}>{t.noOne}</h2>
          <p className={styles.emptyText}>{t.noOneBody}</p>
          <Button
            variant="dark"
            fullWidth
            disabled={!today}
            onClick={() => today && openSheet(organiseFromRequest(request, today))}
          >
            {t.organiseYourself}
          </Button>
        </div>
      )}

      <button
        type="button"
        className={styles.cancelRequest}
        disabled={cancelling}
        onClick={() => setConfirming(true)}
      >
        {t.cancelRequest}
      </button>

      <ConfirmDialog
        open={confirming}
        title={t.cancelTitle}
        body={t.cancelBody}
        cancelLabel={t.keep}
        confirmLabel={t.cancelRequest}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          void cancel();
        }}
      />
    </div>
  );
}
