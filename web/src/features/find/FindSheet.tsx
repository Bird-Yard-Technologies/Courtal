"use client";

import { useEffect, useId, useMemo, useReducer, useRef, useState } from "react";

import { showToast } from "@/components/chrome";
import { Button, Chip, DayButton, SegmentedControl, Switch, TimeTile } from "@/components/controls";
import { closeSheet, parseEntry, Sheet, useSheetStack } from "@/components/sheet";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { browserApi, csrfHeaders } from "@/lib/api/browser";
import { daysFrom, weekdayIndex } from "@/lib/dates";
import { useMe } from "@/lib/me";
import { useToday } from "@/lib/use-today";
import { CityPicker } from "@/features/organise/OrganiseSheet";
import organise from "@/features/organise/organise.module.css";

import {
  allDays,
  canSend,
  daysIn,
  DISTANCES,
  fromRequest,
  initialState,
  makeReducer,
  toInput,
  type DistanceKm,
  type FindReference,
} from "./form";
import styles from "./find.module.css";
import { HourGrid, type GridDay } from "./HourGrid";

/** The sheet's name in the URL: `?sheet=find`, or `?sheet=find:<requestId>` to edit an open request. */
export const FIND_SHEET = "find";

/**
 * The Find a match sheet (screenshots 05-find and 06-findperday): sport, where, level, the days and times
 * someone can play, and how far they will go. Send request sends it to the API.
 *
 * Opened with a request's id, it shows that request to edit, and Send request saves it. What happens after
 * sending (searching, results and Your requests on Home) comes with E6-S4; for now the sheet closes with a
 * short message.
 */
export function FindSheet({ reference }: { reference: FindReference }) {
  const language = useLanguage();
  const messages = useMessages();
  const t = messages.findMatch;
  const id = useId();

  const reduce = useMemo(() => makeReducer(reference), [reference]);
  const [state, dispatch] = useReducer(reduce, reference, (ref) => initialState(ref));
  const touched = useRef(false);
  const act: typeof dispatch = (action) => {
    touched.current = true;
    dispatch(action);
  };
  const [busy, setBusy] = useState(false);
  /** The request last loaded to edit. */
  const [editing, setEditing] = useState<string | null>(null);
  /** Whether the form holds a request loaded to edit, so a new request starts afresh instead. */
  const holdsRequest = useRef(false);

  const today = useToday();
  const week = useMemo(() => (today ? daysFrom(today, 7, language) : []), [today, language]);
  const weekDates = useMemo(() => week.map((d) => d.date), [week]);

  const entry = useSheetStack().find((e) => parseEntry(e).name === FIND_SHEET);
  const open = entry !== undefined;
  const requestId = entry ? parseEntry(entry).param : undefined;
  /** The request Send request saves: only the one the sheet is open on, never one edited earlier. */
  const editingNow = requestId && editing === requestId ? editing : null;

  // A new request starts from the main sport, the level they play it at and their city, as long as the
  // form is untouched. After editing a request, saved or not, it starts afresh.
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;
  const mainSport = me?.mainSport && me.mainSport !== "all" ? me.mainSport : undefined;
  const mainLevel = me?.sports.find((s) => s.sportId === mainSport)?.levelId ?? undefined;
  const homeCity = me?.cityId;
  useEffect(() => {
    if (!open || requestId || (touched.current && !holdsRequest.current)) return;
    holdsRequest.current = false;
    touched.current = false;
    dispatch({
      type: "reset",
      state: initialState(reference, { sportId: mainSport, levelId: mainLevel, cityId: homeCity }),
    });
  }, [open, requestId, mainSport, mainLevel, homeCity, reference]);

  // An open request to edit: load it and fill the form with it.
  useEffect(() => {
    if (!requestId || !weekDates.length) return;
    let current = true;
    browserApi()
      .GET("/api/v1/me/match-requests/{requestId}", { params: { path: { requestId } } })
      .then(({ data }) => {
        if (!current) return;
        if (data && data.status === "open") {
          touched.current = false;
          holdsRequest.current = true;
          dispatch({ type: "reset", state: fromRequest(data, weekDates) });
          setEditing(data.id);
        } else {
          showToast(data ? t.cancelled : t.loadFailed);
          closeSheet();
        }
      })
      .catch(() => {
        if (!current) return;
        showToast(t.loadFailed);
        closeSheet();
      });
    return () => {
      current = false;
    };
  }, [requestId, weekDates, t]);

  const days = daysIn(state, weekDates);
  const ready = canSend(state, weekDates) && (!requestId || editingNow !== null);
  const city = reference.cities.find((c) => c.id === state.cityId) ?? reference.cities[0];
  const gridDays: GridDay[] = week
    .filter((d) => days.includes(d.date))
    .map((d) => ({ ...d, weekday: reference.weekdays[weekdayIndex(d.date)] ?? d.initial }));

  async function send() {
    if (!ready || busy) return;
    setBusy(true);
    try {
      const api = browserApi();
      const body = toInput(reference, state, weekDates);
      const headers = await csrfHeaders(api);
      const { data, response } = editingNow
        ? await api.PUT("/api/v1/me/match-requests/{requestId}", {
            params: { path: { requestId: editingNow } },
            body,
            headers,
          })
        : await api.POST("/api/v1/me/match-requests", { body, headers });
      if (data) {
        showToast(editingNow ? t.saved : t.sent);
        touched.current = false;
        if (!editingNow) {
          dispatch({
            type: "reset",
            state: initialState(reference, {
              sportId: state.sportId,
              levelId: state.levelId,
              cityId: state.cityId,
            }),
          });
        }
        closeSheet();
      } else if (response.status === 401) {
        showToast(t.signIn);
      } else if (response.status === 409) {
        showToast(t.cancelled);
      } else {
        showToast(t.failed);
      }
    } catch {
      showToast(t.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      name={FIND_SHEET}
      title={t.title}
      closeLabel={messages.sheet.close}
      height={95}
      footer={
        <Button fullWidth disabled={!ready || busy} aria-busy={busy || undefined} onClick={send}>
          {t.send}
        </Button>
      }
    >
      <h3 id={`${id}-sport`} className={organise.label}>
        {t.sport}
      </h3>
      <div className={organise.chipScroller} role="group" aria-labelledby={`${id}-sport`}>
        {reference.sports.map((s) => (
          <Chip
            key={s.id}
            pressed={s.id === state.sportId}
            onClick={() => act({ type: "sport", sportId: s.id })}
          >
            {s.label}
          </Chip>
        ))}
      </div>

      <h3 id={`${id}-where`} className={`${organise.label} ${organise.afterChips}`}>
        {t.where}
      </h3>
      <CityPicker
        labelledBy={`${id}-where`}
        cities={reference.cities}
        cityId={city.id}
        sub={city.id === "cluj" ? t.nearYou : t.otherCity}
        onPick={(cityId) => act({ type: "city", cityId })}
      />

      <h3 id={`${id}-level`} className={organise.label}>
        {t.level}
      </h3>
      <SegmentedControl
        labelledBy={`${id}-level`}
        options={reference.levels.map((l) => ({ value: l.id, label: l.label }))}
        value={state.levelId}
        onChange={(levelId) => act({ type: "level", levelId })}
      />

      <div className={organise.labelRow}>
        <h3 id={`${id}-days`} className={organise.label}>
          {t.days}
        </h3>
        <button
          type="button"
          className={styles.textButton}
          disabled={!week.length}
          onClick={() => act({ type: "everyDay", week: weekDates })}
        >
          {allDays(state, weekDates) ? t.clear : t.everyDay}
        </button>
      </div>
      <div className={organise.days} role="group" aria-labelledby={`${id}-days`}>
        {week.map((d) => (
          <DayButton
            key={d.date}
            weekday={d.initial}
            day={d.day}
            label={d.label}
            pressed={days.includes(d.date)}
            onClick={() => act({ type: "toggleDay", day: d.date })}
          />
        ))}
      </div>

      <div className={`${organise.labelRow} ${styles.timesRow}`}>
        <h3 id={`${id}-times`} className={organise.label}>
          {t.times}
        </h3>
        <label className={styles.perDay}>
          <span aria-hidden="true">{t.perDay}</span>
          <Switch
            label={t.perDayLabel}
            checked={state.perDay}
            onChange={(on) => act({ type: "perDay", on })}
          />
        </label>
      </div>
      {state.perDay ? (
        days.length === 0 ? (
          <p className={styles.hint}>{t.pickDaysFirst}</p>
        ) : (
          <>
            <p className={`${styles.hint} ${styles.gridHint}`}>{t.gridHint}</p>
            <HourGrid
              days={gridDays}
              hours={reference.hours}
              picked={state.hours}
              onCells={(cells, on, base) => act({ type: "cells", cells, on, base })}
              onWholeDay={(day) => act({ type: "wholeDay", day })}
            />
          </>
        )
      ) : (
        <div className={organise.tiles} role="group" aria-labelledby={`${id}-times`}>
          {reference.timeWindows.map((w) => (
            <TimeTile
              key={w.id}
              className={w.id === "anytime" ? organise.wideTile : undefined}
              title={w.label}
              detail={w.id === "anytime" ? t.anytimeDetail : w.hours}
              pressed={state.windows.includes(w.id)}
              onClick={() => act({ type: "toggleWindow", windowId: w.id })}
            />
          ))}
        </div>
      )}

      <h3 id={`${id}-distance`} className={organise.label}>
        {t.distance}
      </h3>
      <SegmentedControl
        labelledBy={`${id}-distance`}
        options={DISTANCES.map((km) => ({ value: String(km), label: format(t.km, { km }) }))}
        value={String(state.distanceKm)}
        onChange={(km) => act({ type: "distance", distanceKm: Number(km) as DistanceKm })}
      />
    </Sheet>
  );
}
