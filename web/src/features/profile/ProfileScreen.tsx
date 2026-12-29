"use client";

import Image from "next/image";
import { useRef, useState } from "react";

import { Avatar } from "@/components/cards";
import { SPORT_IMAGES, type SportId } from "@/components/cards/sport-images";
import { ConfirmDialog, showToast } from "@/components/chrome";
import { LoadFailed, RowButton, SegmentedControl } from "@/components/controls";
import { openSheet } from "@/components/sheet";
import { useLanguage, useMessages } from "@/i18n/client";
import { format } from "@/i18n/messages";
import { ACCOUNT_SHEET } from "@/features/account/sheet-names";
import { ConfirmEmailLine } from "@/features/auth/ConfirmEmailLine";
import { YourCourts } from "@/features/booking/YourCourts";
import { GAME_SHEET } from "@/features/game/GameSheet";
import { useMyLevels } from "@/features/level/level-data";
import { LEVEL_SHEET } from "@/features/level/LevelSheet";
import { NOTIFICATIONS_SHEET } from "@/features/notifications/NotificationsSheet";
import { PLACE_SHEET } from "@/features/place/place";
import { useCityName } from "@/features/place/place-api";
import { BLOCKED_SHEET } from "@/features/safety/BlockedSheet";
import { resetMe, useMe } from "@/lib/me";
import { forgetSession, navigation } from "@/lib/session";
import { WELCOME_PATH } from "@/lib/session-paths";
import { useToday } from "@/lib/use-today";

import {
  badgesEarned,
  badgeView,
  historyRow,
  joinedRow,
  levelRows,
  organisedRow,
  positionRows,
  type GameRow,
} from "./profile";
import { deleteAccount, leaveGame, signOut, useProfileData } from "./profile-data";
import styles from "./profile.module.css";
import { ADD_SPORT_SHEET, NAME_SHEET, PHOTO_SHEET, POSITION_SHEET, WHATSAPP_SHEET } from "./sheet-names";
import { useMyWhatsApp } from "./use-whatsapp";
import type { ProfileReference } from "./reference-types";

type GamesTab = "joined" | "organised";
type HistoryTab = "played" | "organised";

/**
 * The Profile tab (screenshot 19-profile): your name and city, your numbers, your level per sport, badges,
 * the games you joined or organise, past games and the settings. A tap on a sport's level opens its level
 * sheet: the survey, or the level it gave (decision D24).
 */
export function ProfileScreen({ reference }: { reference: ProfileReference }) {
  const messages = useMessages();
  const t = messages.profile;
  const language = useLanguage();
  const today = useToday();
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;
  const cityName = useCityName(me?.cityId, reference.cities);
  const placeName = me?.place?.name ?? cityName;
  const data = useProfileData(!!me);
  const levels = useMyLevels(me?.id);
  const whatsApp = useMyWhatsApp(!!me);

  const [gamesTab, setGamesTab] = useState<GamesTab>("joined");
  const [historyTab, setHistoryTab] = useState<HistoryTab>("played");
  const [leaving, setLeaving] = useState<GameRow | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  /** The games whose Cancel or Leave is on its way, so a second tap does nothing. */
  const inFlight = useRef(new Set<string>());
  const [working, setWorking] = useState<readonly string[]>([]);
  /** The games you are out of since the page loaded: they go at once, before the list loads again. */
  const [gone, setGone] = useState<readonly string[]>([]);

  // A game opens its sheet: the game sheet for one you joined, the organiser sheet for your own.
  const openGame = (row: GameRow) => openSheet(`${GAME_SHEET}:${row.id}`);

  const rows = me ? levelRows(me.sports, data.stats, levels, reference, t, language) : [];
  const positions = me ? positionRows(me.sports, data.stats, reference, t) : [];
  const badges = data.badges ?? [];
  const gameRows =
    gamesTab === "joined"
      ? (data.joined ?? [])
          .filter((game) => !gone.includes(game.id))
          .map((game) => joinedRow(game, t, language))
      : (data.organised ?? []).map((game) =>
          organisedRow(game, data.candidateDays[game.id], today ?? "", t, language),
        );
  const gamesLoaded = gamesTab === "joined" ? data.joined : data.organised;
  const history = (data.history ?? [])
    .filter((game) => historyTab === "played" || game.organisedByMe)
    .map((game) => historyRow(game, historyTab, t, language));

  const failed = <LoadFailed className={styles.note} text={t.failed} />;

  /** Cancels the request in a row, or leaves its game, once: a second tap while it runs does nothing. */
  async function getOut(row: GameRow, from: "requested" | "accepted", doneText: string) {
    if (inFlight.current.has(row.id)) return;
    inFlight.current.add(row.id);
    setWorking([...inFlight.current]);
    const result = await leaveGame(row.id, from);
    inFlight.current.delete(row.id);
    setWorking([...inFlight.current]);
    if (result === "accepted") {
      // Accepted since the page loaded: the row now reads Confirmed, and leaving takes the question.
      setLeaving(row);
      return;
    }
    if (result !== "failed") setGone((ids) => [...ids, row.id]);
    showToast(result === "done" ? doneText : result === "gone" ? t.gameGone : t.actionFailed);
  }

  function act(row: GameRow) {
    if (row.action === "manage") openGame(row);
    else if (row.action === "leave") setLeaving(row);
    else void getOut(row, "requested", t.requestCancelled);
  }

  function leave() {
    const row = leaving;
    setLeaving(null);
    if (row) void getOut(row, "accepted", t.leftGame);
  }

  async function leaveAccount(action: () => Promise<boolean>, failedText: string) {
    setConfirmDelete(false);
    if (busy) return;
    setBusy(true);
    if (await action()) {
      // Forget the account and the session, and load Welcome afresh, so nothing of the account is left
      // in this browser: no screen shows it again, and the pages behind sign-in are closed.
      forgetSession();
      resetMe();
      navigation.go(WELCOME_PATH);
      return;
    }
    setBusy(false);
    showToast(failedText);
  }

  // Without the user there is nothing to show: say so instead of an empty page. Signed-out visitors go
  // to Welcome once E2-S9 is built.
  if (meState.status === "failed" || meState.status === "signed-out") {
    return (
      <div className={styles.page}>
        <h1 className={styles.hidden}>{t.title}</h1>
        {meState.status === "failed" ? (
          <LoadFailed className={styles.note} text={t.loadFailed} />
        ) : (
          <p className={styles.note}>{t.signedOut}</p>
        )}
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.hidden}>{t.title}</h1>

      <div className={styles.top}>
        {/* Your photo (COURTAL-206): a tap adds, changes or removes it. */}
        <button
          type="button"
          className={styles.photoButton}
          aria-label={me?.avatarUrl ? t.changePhoto : t.addPhoto}
          disabled={!me}
          onClick={() => openSheet(PHOTO_SHEET)}
        >
          <Avatar name={me?.firstName ?? ""} photo={me?.avatarUrl} tone="you" size="large" />
          <span className={styles.photoMark} aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24">
              <path
                d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM8.8 13.2a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0-6.4 0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </button>
        <div className={styles.who}>
          <p className={styles.name}>{me?.firstName}</p>
          {me ? (
            // Your place (COURTAL-140), with Change. Before you set one, your city.
            <p className={styles.city}>
              <span className={styles.cityName}>{placeName}</span>
              <button
                type="button"
                className={styles.cityChange}
                aria-label={format(messages.place.changeLabel, { name: placeName })}
                onClick={() => openSheet(PLACE_SHEET)}
              >
                {messages.place.change}
              </button>
            </p>
          ) : null}
        </div>
        {me ? (
          <button
            type="button"
            className={styles.edit}
            aria-label={t.changeName}
            onClick={() => openSheet(NAME_SHEET)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        ) : null}
      </div>

      {/* While the email is not confirmed, no notification email goes to it (COURTAL-168). */}
      {me && me.emailConfirmedAt === null ? <ConfirmEmailLine email={me.email} /> : null}

      <ul className={styles.stats} aria-busy={data.stats === undefined || undefined}>
        {[
          { n: data.stats?.gamesPlayed, label: t.gamesPlayed },
          { n: data.stats?.organised, label: t.organised },
          { n: data.stats?.newPlayers, label: t.newPlayers },
        ].map((stat) => (
          <li key={stat.label} className={styles.stat}>
            <span className={styles.statNumber}>
              {stat.n ??
                (data.stats === undefined ? <span className={styles.waiting} aria-hidden="true" /> : " ")}
            </span>
            <span className={styles.statLabel}>{stat.label}</span>
          </li>
        ))}
      </ul>
      {data.stats === null ? failed : null}

      <section aria-labelledby="profile-level">
        <h2 id="profile-level" className={styles.sectionTitle}>
          {t.level}
        </h2>
        {me ? (
          <div className={styles.card}>
            {rows.length === 0 ? <p className={styles.cardNote}>{t.noSports}</p> : null}
            {rows.map((row) => (
              <button
                key={row.sportId}
                type="button"
                className={styles.levelRow}
                onClick={() => openSheet(`${LEVEL_SHEET}:${row.sportId}`)}
              >
                <span className={styles.levelHead}>
                  <span className={styles.levelSport}>{row.sport}</span>
                  <span className={styles.levelName}>{row.level}</span>
                </span>
                <span className={styles.bars} aria-hidden="true">
                  {Array.from({ length: row.bars }, (_, i) => (
                    <span key={i} className={i < row.filled ? styles.barOn : styles.bar} />
                  ))}
                </span>
                <span className={styles.levelNote}>{row.note}</span>
                <span className={styles.hidden}>{row.surveyed ? t.changeLevel : t.setLevel}</span>
              </button>
            ))}
            <button type="button" className={styles.addRow} onClick={() => openSheet(ADD_SPORT_SHEET)}>
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M12 5v14M5 12h14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              {t.addSport}
            </button>
          </div>
        ) : null}
      </section>

      {/* The position you like to play, for each of your sports that has positions (COURTAL-195). */}
      {positions.length ? (
        <section aria-labelledby="profile-position">
          <h2 id="profile-position" className={styles.sectionTitle}>
            {t.position}
          </h2>
          <div className={styles.card}>
            {positions.map((row) => (
              <button
                key={row.sportId}
                type="button"
                className={styles.positionRow}
                onClick={() => openSheet(`${POSITION_SHEET}:${row.sportId}`)}
              >
                <span className={styles.positionText}>
                  <span className={styles.levelSport}>{row.sport}</span>{" "}
                  <span className={styles.positionName}>{row.position}</span>
                </span>
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className={styles.chevron}>
                  <path
                    d="M9 5l7 7-7 7"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="profile-badges">
        <div className={styles.sectionHead}>
          <h2 id="profile-badges" className={styles.sectionTitleInline}>
            {t.badges}
          </h2>
          {badges.length ? <span className={styles.count}>{badgesEarned(badges, t)}</span> : null}
        </div>
        {data.badges === null ? failed : null}
        {badges.length ? (
          <ul className={styles.badges}>
            {badges.map((badge) => {
              const view = badgeView(badge, t, language);
              return (
                <li key={view.id} className={styles.badge} data-earned={view.earned || undefined}>
                  <span className={styles.hidden}>{view.label}</span>
                  <span className={view.earned ? styles.medal : styles.medalLocked} aria-hidden="true">
                    <svg width="26" height="26" viewBox="0 0 24 24">
                      <path
                        d={view.iconPath}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <span className={styles.badgeTitle} aria-hidden="true">
                    {view.title}
                  </span>
                  {view.earned ? null : (
                    <span className={styles.progress} aria-hidden="true">
                      <span className={styles.progressFill} style={{ width: `${view.percent}%` }} />
                    </span>
                  )}
                  <span className={styles.badgeCaption} aria-hidden="true">
                    {view.caption}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>

      <YourCourts enabled={!!me} />

      <section aria-labelledby="profile-games">
        <h2 id="profile-games" className={styles.sectionTitle}>
          {t.yourGames}
        </h2>
        <SegmentedControl<GamesTab>
          labelledBy="profile-games"
          value={gamesTab}
          onChange={setGamesTab}
          options={[
            { value: "joined", label: t.joined },
            { value: "organised", label: t.organisedTab },
          ]}
        />
        {gamesLoaded === null ? failed : null}
        {gamesLoaded && gameRows.length === 0 ? (
          <p className={styles.empty}>{gamesTab === "joined" ? t.noJoined : t.noOrganised}</p>
        ) : null}
        {gameRows.length ? (
          <ul className={styles.list}>
            {gameRows.map((row) => (
              <li key={row.id} className={styles.gameRow}>
                <button type="button" className={styles.gameOpen} onClick={() => openGame(row)}>
                  <span className={row.organised ? styles.tileOrganised : styles.tile} aria-hidden="true">
                    <span className={styles.tileMonth}>{row.month}</span>
                    <span className={styles.tileDay}>{row.day}</span>
                  </span>
                  <span className={styles.gameText}>
                    <span className={styles.gameTitle}>{row.title}</span>
                    <span className={styles.gameSub}>{row.sub}</span>
                    <span className={row.statusTone === "green" ? styles.statusGreen : styles.status}>
                      {row.status}
                    </span>
                  </span>
                </button>
                <RowButton
                  aria-label={row.actionLabel}
                  aria-busy={working.includes(row.id) || undefined}
                  disabled={working.includes(row.id)}
                  onClick={() => act(row)}
                >
                  {row.actionText}
                </RowButton>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section aria-labelledby="profile-history">
        <h2 id="profile-history" className={styles.sectionTitle}>
          {t.history}
        </h2>
        <SegmentedControl<HistoryTab>
          labelledBy="profile-history"
          value={historyTab}
          onChange={setHistoryTab}
          options={[
            { value: "played", label: t.played },
            { value: "organised", label: t.organisedPast },
          ]}
        />
        {data.history === null ? failed : null}
        {data.history && history.length === 0 ? (
          <p className={styles.empty}>{historyTab === "played" ? t.noPlayed : t.noOrganisedPast}</p>
        ) : null}
        {history.length ? (
          <ul className={styles.list}>
            {history.map((row) => (
              <li key={row.id} className={styles.historyRow}>
                <Image
                  src={SPORT_IMAGES[row.sport as SportId] ?? SPORT_IMAGES.football}
                  alt=""
                  className={styles.historyImage}
                  sizes="56px"
                />
                <div className={styles.historyText}>
                  <div className={styles.historyHead}>
                    <span className={styles.historyTitle}>{row.title}</span>
                    <span className={styles.historyDate}>{row.date}</span>
                  </div>
                  <div className={styles.historyLine}>{row.venue}</div>
                  <div className={styles.historyMeta}>{row.meta}</div>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section aria-label={t.settings} className={styles.settings}>
        <button type="button" className={styles.settingsRow} onClick={() => openSheet(ACCOUNT_SHEET)}>
          <span>{messages.account.title}</span>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className={styles.chevron}>
            <path
              d="M9 5l7 7-7 7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        </button>
        <button type="button" className={styles.settingsRow} onClick={() => openSheet(NOTIFICATIONS_SHEET)}>
          <span>{t.notifications}</span>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className={styles.chevron}>
            <path
              d="M9 5l7 7-7 7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        </button>
        {/* The number the WhatsApp bot knows you by (COURTAL-278); not where the site has no WhatsApp. */}
        {whatsApp && (whatsApp.available || whatsApp.linkedAt) ? (
          <button type="button" className={styles.settingsRow} onClick={() => openSheet(WHATSAPP_SHEET)}>
            <span className={styles.settingsText}>
              <span>WhatsApp</span>
              <span className={styles.settingsValue}>
                {whatsApp.linkedAt ? messages.whatsapp.linked : messages.whatsapp.notLinked}
              </span>
            </span>
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className={styles.chevron}>
              <path
                d="M9 5l7 7-7 7"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        ) : null}
        {/* The players you blocked, with Unblock (COURTAL-171) */}
        <button type="button" className={styles.settingsRow} onClick={() => openSheet(BLOCKED_SHEET)}>
          <span>{messages.safety.blockedPeople}</span>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className={styles.chevron}>
            <path
              d="M9 5l7 7-7 7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        </button>
        <button
          type="button"
          className={styles.settingsDanger}
          disabled={!me || busy}
          onClick={() => setConfirmDelete(true)}
        >
          {t.deleteAccount}
        </button>
        <button
          type="button"
          className={styles.settingsDanger}
          disabled={busy}
          onClick={() => leaveAccount(signOut, t.signOutFailed)}
        >
          {t.signOut}
        </button>
      </section>

      <ConfirmDialog
        open={!!leaving}
        title={t.leaveTitle}
        body={format(t.leaveBody, { name: leaving?.organiserFirstName ?? "" })}
        cancelLabel={t.stay}
        confirmLabel={t.leave}
        onCancel={() => setLeaving(null)}
        onConfirm={leave}
      />
      <ConfirmDialog
        open={confirmDelete}
        title={t.deleteTitle}
        body={t.deleteBody}
        cancelLabel={t.keep}
        confirmLabel={t.deleteAccount}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => leaveAccount(deleteAccount, t.deleteFailed)}
      />
    </div>
  );
}
