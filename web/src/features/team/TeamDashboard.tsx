"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Button, buttonClassName } from "@/components/controls";
import { useLanguage, useMessages } from "@/i18n/client";
import { format } from "@/i18n/messages";
import { bucharestTime, shortDate, spokenDate } from "@/lib/dates";

import {
  bars,
  loadActivity,
  peak,
  REFRESH_MS,
  type ActivityDay,
  type ActivityResult,
  type Bar,
} from "./activity";
import styles from "./team.module.css";

type State = { status: "loading" } | (ActivityResult & { at?: string });

/**
 * The Courtal team's dashboard (COURTAL-258): how many signed-in people use Courtal now, today and on
 * each of the last 30 days. Only the team (the backend's TEAM_EMAILS) gets the numbers; anyone else sees a
 * short note. The numbers refresh every minute while the page is visible.
 */
export function TeamDashboard() {
  const t = useMessages().team;
  const [state, setState] = useState<State>({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    const result = await loadActivity();
    setRefreshing(false);
    setState((before) =>
      // A failed refresh keeps the numbers already on screen.
      result.status === "failed" && before.status === "ready"
        ? before
        : { ...result, at: new Date().toISOString() },
    );
  }, []);

  useEffect(() => {
    // The first load and the minute's refresh are both a call made outside React's render.
    const first = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <p className={`text-label ${styles.eyebrow}`}>{t.eyebrow}</p>
        <h1 className="text-screen-title">{t.heading}</h1>
      </header>
      {state.status === "loading" && (
        <p className={`text-secondary ${styles.note}`} role="status">
          {t.loading}
        </p>
      )}
      {state.status === "forbidden" && <Notice text={t.forbidden} action={<HomeLink label={t.goHome} />} />}
      {state.status === "failed" && (
        <Notice
          text={t.failed}
          action={
            <Button variant="dark" size="medium" onClick={() => void refresh()} disabled={refreshing}>
              {t.tryAgain}
            </Button>
          }
        />
      )}
      {state.status === "ready" && (
        <Numbers state={state} refreshing={refreshing} onRefresh={() => void refresh()} />
      )}
    </main>
  );
}

function Numbers({
  state,
  refreshing,
  onRefresh,
}: {
  state: Extract<State, { status: "ready" }>;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const t = useMessages().team;
  const language = useLanguage();
  const { activity } = state;
  const active = bars(activity, (day) => day.activeUsers);
  const signUps = bars(activity, (day) => day.newUsers);
  const newestFirst: { day: ActivityDay; today: boolean }[] = [
    { day: activity.today, today: true },
    ...[...activity.days].reverse().map((day) => ({ day, today: false })),
  ];
  return (
    <>
      <p className={`text-secondary ${styles.note}`}>{t.intro}</p>
      <section className={styles.tiles} aria-label={t.tilesLabel}>
        <Tile label={t.activeNow} value={activity.activeNow} hint={t.activeNowHint} live />
        <Tile label={t.today} value={activity.today.activeUsers} hint={t.differentPeople} />
        <Tile label={t.newToday} value={activity.today.newUsers} hint={t.accounts} />
        <Tile label={t.last7} value={activity.activeLast7Days} hint={t.differentPeople} />
        <Tile label={t.last30} value={activity.activeLast30Days} hint={t.differentPeople} />
      </section>
      <div className={styles.updated}>
        <p className="text-caption">
          {state.at ? format(t.updated, { time: bucharestTime(state.at) }) : null}
        </p>
        <button type="button" className={styles.refresh} onClick={onRefresh} disabled={refreshing}>
          {t.refresh}
        </button>
      </div>
      <Chart title={t.activeChart} list={active} />
      <Chart title={t.newChart} list={signUps} />
      {activity.days.length === 0 && <p className={`text-secondary ${styles.note}`}>{t.noDays}</p>}
      <section className={styles.card} aria-labelledby="team-days">
        <h2 id="team-days" className="text-section-title">
          {t.table}
        </h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">{t.day}</th>
                <th scope="col">{t.active}</th>
                <th scope="col">{t.newUsers}</th>
              </tr>
            </thead>
            <tbody>
              {newestFirst.map(({ day, today }) => (
                <tr key={day.day}>
                  <th scope="row">
                    {shortDate(day.day, language)}
                    {today && <span className={styles.soFar}> {t.soFar}</span>}
                  </th>
                  <td>{day.activeUsers}</td>
                  <td>{day.newUsers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function Tile({ label, value, hint, live }: { label: string; value: number; hint: string; live?: boolean }) {
  return (
    <div className={styles.tile}>
      <p className={`text-label ${styles.tileLabel}`}>
        {live && <span className={styles.liveDot} aria-hidden="true" />}
        {label}
      </p>
      <p className={styles.tileValue}>{value}</p>
      <p className="text-caption">{hint}</p>
    </div>
  );
}

/**
 * A bar per day, today last and lighter, since it is not over. The bars are a picture with a summary for
 * screen readers; the table below has every number.
 */
function Chart({ title, list }: { title: string; list: Bar[] }) {
  const t = useMessages().team;
  const language = useLanguage();
  const top = peak(list);
  const first = list[0];
  const last = list[list.length - 1];
  const summary = top
    ? format(t.chartSummary, {
        days: list.length,
        highest: top.value,
        day: spokenDate(top.day, language),
      })
    : title;
  return (
    <section className={styles.card} aria-label={title}>
      <h2 className="text-section-title">{title}</h2>
      <div className={styles.chart} role="img" aria-label={summary}>
        <span className={`text-caption ${styles.axisTop}`} aria-hidden="true">
          {top?.value ?? 0}
        </span>
        <div className={styles.plot}>
          {list.map((bar) => (
            <div key={bar.day} className={styles.column}>
              <div
                className={`${styles.bar} ${bar.today ? styles.barToday : ""}`}
                style={{ height: `${Math.max(bar.share * 100, bar.value > 0 ? 2 : 0)}%` }}
              />
              <span className={styles.tooltip} aria-hidden="true">
                {format(t.barLabel, { day: shortDate(bar.day, language), count: bar.value })}
                {bar.today ? ` ${t.soFar}` : ""}
              </span>
            </div>
          ))}
        </div>
      </div>
      {first && last && (
        <div className={`text-caption ${styles.axis}`} aria-hidden="true">
          <span>{shortDate(first.day, language)}</span>
          <span>
            {last.today ? `${shortDate(last.day, language)} ${t.soFar}` : shortDate(last.day, language)}
          </span>
        </div>
      )}
    </section>
  );
}

function Notice({ text, action }: { text: string; action: React.ReactNode }) {
  return (
    <div className={styles.notice}>
      <p className="text-body">{text}</p>
      {action}
    </div>
  );
}

function HomeLink({ label }: { label: string }) {
  return (
    <Link href="/" className={buttonClassName({ variant: "dark", size: "medium" })}>
      {label}
    </Link>
  );
}
