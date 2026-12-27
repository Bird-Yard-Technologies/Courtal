"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useReducer, useRef, useState } from "react";

import { showToast } from "@/components/chrome";
import { Button, Chip, DayButton, FormPart, SegmentedControl, Switch, TimeTile } from "@/components/controls";
import { closeSheet, closeSheetsThen, openSheet, parseEntry, Sheet, useSheetStack } from "@/components/sheet";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { browserApi, csrfHeaders } from "@/lib/api/browser";
import { daysFrom, weekdayIndex } from "@/lib/dates";
import { fieldErrors, type Missing } from "@/lib/form-steps";
import { useMe } from "@/lib/me";
import { useFormSteps } from "@/lib/use-form-steps";
import { useToday } from "@/lib/use-today";
import { sportInText } from "@/features/level/level";
import { LEVEL_SHEET } from "@/features/level/LevelSheet";
import { CityPicker } from "@/features/organise/OrganiseSheet";
import organise from "@/features/organise/organise.module.css";
import { dropRequest, keepRequest, startSearching } from "@/features/requests/requests-data";
import { resultsHref, showsResults } from "@/features/requests/results-url";

import {
  allDays,
  daysIn,
  DISTANCES,
  FIND_PARTS,
  fromRequest,
  initialState,
  isUnleveled,
  makeReducer,
  missingIn,
  partOfField,
  partValues,
  startFrom,
  toInput,
  whereIn,
  type DistanceKm,
  type FindPart,
  type FindReference,
} from "./form";
import styles from "./find.module.css";
import { HourGrid, type GridDay } from "./HourGrid";
import { useHere } from "./use-here";

/** The sheet's name in the URL: `?sheet=find`, or `?sheet=find:<requestId>` to edit an open request. */
export const FIND_SHEET = "find";

/**
 * The Find a match sheet (screenshots 05-find and 06-findperday): sport, where, the days and times someone
 * can play, and how far they will go.
 *
 * Where is the city the player is in now, unless they pick another (D7): the sheet asks for the device's
 * location when it opens. Distance is measured from there, so it shows only while that city is searched.
 * Nothing about the place is kept in the profile.
 *
 * There is no level to pick: a game matches when the player's own level for the sport is inside the game's
 * range (decisions D7 and D24). A player with no level for the sport is offered its survey first, and told
 * that only Beginner games match them until they take it; they can skip it and still search.
 *
 * The form is filled in one part at a time (COURTAL-130): Times is greyed out until a day is picked, and
 * Distance until a time is. Send request can always be pressed: with something missing it sends nothing
 * and marks the incomplete parts in red, each with a line saying what is missing.
 *
 * Opened with a request's id, it shows that request to edit, and Send request saves it. After sending or
 * saving, the sheet closes and Home shows "Finding your match", then the request's results.
 */
export function FindSheet({ reference }: { reference: FindReference }) {
  const language = useLanguage();
  const messages = useMessages();
  const t = messages.findMatch;
  const router = useRouter();
  const id = useId();

  const reduce = useMemo(() => makeReducer(reference), [reference]);
  const [state, dispatch] = useReducer(reduce, reference, (ref) => initialState(ref));
  const touched = useRef(false);
  const act: typeof dispatch = (action) => {
    touched.current = true;
    dispatch(action);
  };
  const [busy, setBusy] = useState(false);
  /** The request loaded to edit, while the sheet is open on it. */
  const [editing, setEditing] = useState<string | null>(null);
  /** Whether the form holds a request loaded to edit, so a new request starts afresh instead. */
  const holdsRequest = useRef(false);
  /** The sport whose survey offer was skipped, while the sheet is open: it is offered again next time. */
  const [skippedSurvey, setSkippedSurvey] = useState<string | null>(null);

  const today = useToday();
  const week = useMemo(() => (today ? daysFrom(today, 7, language) : []), [today, language]);
  const weekDates = useMemo(() => week.map((d) => d.date), [week]);
  // For loading a request: it reads the week when the answer arrives, and is not loaded again at midnight.
  const latestWeek = useRef(weekDates);
  useEffect(() => {
    latestWeek.current = weekDates;
  });
  const hasWeek = weekDates.length > 0;

  const entry = useSheetStack().find((e) => parseEntry(e).name === FIND_SHEET);
  const open = entry !== undefined;
  const requestId = entry ? parseEntry(entry).param : undefined;
  /** The request Send request saves: only the one the sheet is open on, never one edited earlier. */
  const editingNow = requestId && editing === requestId ? editing : null;
  /** A request to edit is on its way: until it arrives the form shows something else, so it is not used. */
  const loading = !!requestId && !editingNow;

  // A new request starts from the main sport and their city, as long as the form is untouched. After editing a request, saved or not, it starts afresh.
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;
  const start = startFrom(reference, me);
  const { sportId: startSport, cityId: startCity } = start;
  useEffect(() => {
    if (!open || requestId || (touched.current && !holdsRequest.current)) return;
    holdsRequest.current = false;
    touched.current = false;
    dispatch({
      type: "reset",
      state: initialState(reference, { sportId: startSport, cityId: startCity }),
    });
  }, [open, requestId, startSport, startCity, reference]);

  // Until the device answers, Where shows the player's own city, and Distance stays as it may be needed.
  const { here, known, set: setHere } = useHere(open);
  const where = whereIn(state, here ?? null);
  const locating = open && here === undefined && !state.cityPicked;
  const measured = here === undefined || where.near !== null;

  // An open request to edit: load it and fill the form with it, each time the sheet opens on it.
  useEffect(() => {
    if (!requestId || !hasWeek) return;
    let current = true;
    browserApi()
      .GET("/api/v1/me/match-requests/{requestId}", { params: { path: { requestId } } })
      .then(({ data }) => {
        if (!current) return;
        if (data && data.status === "open") {
          touched.current = false;
          holdsRequest.current = true;
          dispatch({ type: "reset", state: fromRequest(data, latestWeek.current) });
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
      // Closed, or open on another request: what the form holds is no longer this request as saved.
      setEditing(null);
    };
  }, [requestId, hasWeek, t]);

  const days = daysIn(state, weekDates);
  const needs = missingIn(state, weekDates);
  const missing: Missing<FindPart> = {};
  if (needs.days) missing.days = t.missingDays;
  if (needs.times) missing.times = needs.times === "hours" ? t.missingHours : t.missingTimes;
  const steps = useFormSteps({
    order: FIND_PARTS,
    missing,
    values: partValues(state, weekDates),
    active: open && !loading,
  });
  const gridDays: GridDay[] = week
    .filter((d) => days.includes(d.date))
    .map((d) => ({ ...d, weekday: reference.weekdays[weekdayIndex(d.date)] ?? d.initial }));

  // No level for the sport being searched (D7): the survey is offered, and can be skipped.
  const sport = reference.sports.find((s) => s.id === state.sportId);
  const sportName = sportInText(sport?.label ?? "", language);
  const unleveled = isUnleveled(me, state.sportId);
  const skipped = skippedSurvey === state.sportId;

  async function send() {
    if (busy || loading || !hasWeek || !steps.check()) return;
    setBusy(true);
    try {
      // The city on screen is the one searched, also when the device answers only now.
      const place = await known();
      const near = place?.cityId === where.cityId ? place.near : null;
      const api = browserApi();
      const body = toInput(reference, state, weekDates, { cityId: where.cityId, near });
      const headers = await csrfHeaders(api);
      const { data, error, response } = editingNow
        ? await api.PUT("/api/v1/me/match-requests/{requestId}", {
            params: { path: { requestId: editingNow } },
            body,
            headers,
          })
        : await api.POST("/api/v1/me/match-requests", { body, headers });
      if (data) {
        // The next new request starts afresh when the sheet opens again.
        touched.current = false;
        // Home shows "Finding your match", then the request's results (COURTAL-84).
        keepRequest(data);
        startSearching(data.id);
        closeSheetsThen(() => {
          if (!showsResults(data.id)) router.push(resultsHref(data.id));
        });
      } else if (response.status === 401) {
        showToast(t.signIn);
      } else if (editingNow && (response.status === 409 || response.status === 404)) {
        // Cancelled or gone since it was opened: it can never be saved, so the sheet does not stay on it.
        dropRequest(editingNow);
        showToast(t.cancelled);
        closeSheet();
      } else if (response.status === 400 && steps.refuse(fieldErrors(error, partOfField))) {
        // The API named the parts it does not accept: they are marked, each with its message.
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
        <Button fullWidth disabled={busy || loading} aria-busy={busy || undefined} onClick={send}>
          {t.send}
        </Button>
      }
    >
      {/* Busy until the player is known: the sport, the city and whether they have a level come from them. */}
      <div className={styles.form} inert={loading} aria-busy={meState.status === "loading" || undefined}>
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

        {unleveled && sport ? (
          skipped ? (
            <p className={styles.beginnerNote}>
              {format(t.beginnerOnly, { level: reference.beginner, sport: sportName })}
              <button
                type="button"
                className={styles.textButton}
                onClick={() => openSheet(`${LEVEL_SHEET}:${sport.id}`)}
              >
                {t.takeSurvey}
              </button>
            </p>
          ) : (
            <div className={styles.offer} role="group" aria-labelledby={`${id}-survey`}>
              <p id={`${id}-survey`} className={styles.offerTitle}>
                {format(t.surveyTitle, { sport: sportName })}
              </p>
              <p className={styles.offerText}>{format(t.surveyBody, { level: reference.beginner })}</p>
              <div className={styles.offerButtons}>
                <Button size="medium" onClick={() => openSheet(`${LEVEL_SHEET}:${sport.id}`)}>
                  {t.takeSurvey}
                </Button>
                <button type="button" className={styles.skip} onClick={() => setSkippedSurvey(sport.id)}>
                  {t.skipSurvey}
                </button>
              </div>
            </div>
          )
        ) : null}

        <h3 id={`${id}-where`} className={`${organise.label} ${organise.afterChips}`}>
          {t.where}
        </h3>
        <CityPicker
          labelledBy={`${id}-where`}
          cities={reference.cities}
          cityId={where.cityId}
          sub={locating ? t.locating : t.otherCity}
          once
          onPick={(cityId, location) => {
            if (location) setHere({ near: location, cityId });
            act({ type: "city", cityId });
          }}
        />

        <FormPart
          ref={steps.ref("days")}
          labelledBy={`${id}-days`}
          error={steps.error("days")}
          head={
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
          }
        >
          <div className={organise.days}>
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
        </FormPart>

        <FormPart
          ref={steps.ref("times")}
          labelledBy={`${id}-times`}
          locked={steps.locked("times")}
          lockedHint={state.perDay ? t.pickDaysFirst : t.daysFirst}
          error={steps.error("times")}
          head={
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
          }
        >
          {state.perDay ? (
            days.length === 0 ? null : (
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
            <div className={organise.tiles}>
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
        </FormPart>

        {measured ? (
          <FormPart
            ref={steps.ref("distance")}
            labelledBy={`${id}-distance`}
            locked={steps.locked("distance")}
            lockedHint={t.timesFirst}
            error={steps.error("distance")}
            head={
              <h3 id={`${id}-distance`} className={organise.label}>
                {t.distance}
              </h3>
            }
          >
            <SegmentedControl
              labelledBy={`${id}-distance`}
              options={DISTANCES.map((km) => ({ value: String(km), label: format(t.km, { km }) }))}
              value={String(state.distanceKm)}
              onChange={(km) => act({ type: "distance", distanceKm: Number(km) as DistanceKm })}
            />
          </FormPart>
        ) : null}
      </div>
    </Sheet>
  );
}
