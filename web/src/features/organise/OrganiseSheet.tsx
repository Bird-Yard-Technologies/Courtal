"use client";

import { useEffect, useId, useMemo, useReducer, useRef, useState } from "react";

import { ConfirmDialog, showToast } from "@/components/chrome";
import {
  Button,
  CheckboxRow,
  Chip,
  DayButton,
  FormPart,
  SegmentedControl,
  SwitchRow,
  TimeTile,
  TextArea,
} from "@/components/controls";
import { closeSheet, parseEntry, replaceSheet, Sheet, useSheetStack } from "@/components/sheet";
import { format, type Messages } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { browserApi, csrfHeaders } from "@/lib/api/browser";
import type { components } from "@/lib/api/schema";
import { bucharestTime, daysFrom, longDate, weekdayOf } from "@/lib/dates";
import { keepDraft, readDraft } from "@/lib/draft";
import { fieldErrors, type Missing } from "@/lib/form-steps";
import { useMe } from "@/lib/me";
import { isShortened, publicName } from "@/lib/public-name";
import { useFormSteps } from "@/lib/use-form-steps";
import { useTimeNow, useToday } from "@/lib/use-today";
import type { OrganiseReference } from "@/lib/reference";
import { myGamesChanged } from "@/features/game/my-games";
import { plural } from "@/features/games/card";
import { offerPush } from "@/features/notifications/push-offer";
import { useMyGroups } from "@/features/groups/groups-api";
import { rememberGame } from "@/features/share/game-cache";
import { PlaceSearch } from "@/features/place/PlaceSearch";
import { useCityName } from "@/features/place/place-api";

import { SameTime } from "../booking/SameTime";

import { isFilledIn, ORGANISE_DRAFT, usableDraft, type OrganiseDraft } from "./draft";
import {
  asksScope,
  EDIT_SHEET,
  editInput,
  hidesRepeat,
  rebased,
  stateFromGame,
  type EditScope,
  type Game,
} from "./edit";
import {
  factsOf,
  filledCount,
  hasPassed,
  keepsStart,
  firstFreeRow,
  formatOf,
  freeSpots,
  hasPositionChoice,
  HOURS,
  initialState,
  LATE_HOURS,
  LENGTHS,
  makeReducer,
  MAX_NOTES,
  missingIn,
  notesExampleOf,
  partOfField,
  partsOf,
  partValues,
  positionsEnabled,
  REPEATS,
  rowsOf,
  toGameInput,
  type Now,
  type OrganisePart,
  type OrganiseState,
  type VenueFacts,
} from "./form";
import styles from "./organise.module.css";
import { parsePreset, presetActions } from "./preset";
import { knownVenue, loadVenue } from "@/features/courts/use-venues";
import { useGameCourt, type GameCourt } from "./use-game-court";
import { whenOf, type OldCourt } from "./court";
import { price, span } from "@/features/booking/booking";
import { TimesList } from "@/features/booking/TimesPicker";
import { VenueMap } from "./VenueMap";
import { VenueSearch } from "./VenueSearch";

type Teammate = components["schemas"]["PlayedWith"];

/** The sheet's name in the URL: `?sheet=organise`. */
export const ORGANISE_SHEET = "organise";

const pad = (n: number) => String(n).padStart(2, "0");

type Problem = { type?: string };

/**
 * The Organise a game sheet (screenshot 09-organise). The form stays filled in while the sheet is closed
 * and opened again, and after a refresh (COURTAL-319); Create game sends it to the API, then the Share sheet takes its place.
 *
 * From the venue down, the form is filled in one part at a time (COURTAL-130): a part is greyed out until
 * the part above it is complete. Create game can always be pressed: with something missing it sends
 * nothing and marks the incomplete parts in red, each with a line saying what is missing. The venue is
 * found with a search (VenueSearch.tsx).
 *
 * With `edit` it is the Edit game sheet, `?sheet=edit:{gameId}`, opened from the organiser sheet: the same
 * form filled in from the game each time it opens, with Save changes instead of Create game. It keeps its
 * own form, so editing a game leaves a game you were about to create as you left it.
 */
export function OrganiseSheet({ reference, edit = false }: { reference: OrganiseReference; edit?: boolean }) {
  const language = useLanguage();
  const messages = useMessages();
  const t = messages.organise;
  const id = useId();
  const sheetName = edit ? EDIT_SHEET : ORGANISE_SHEET;

  const reduce = useMemo(() => makeReducer(reference), [reference]);
  const [state, dispatch] = useReducer(reduce, reference, (ref) => initialState(ref));
  const touched = useRef(false);
  const requestKey = useRef<{ of: string; id: string } | null>(null);
  const act: typeof dispatch = (action) => {
    touched.current = true;
    dispatch(action);
  };

  const entry = useSheetStack().findLast((e) => parseEntry(e).name === sheetName);
  const open = entry !== undefined;
  const param = entry === undefined ? undefined : parseEntry(entry).param;
  const presetParam = edit ? undefined : param;
  const editId = edit ? param : undefined;
  const today = useToday();
  const timeNow = useTimeNow();
  const now = today && timeNow ? { today, time: timeNow } : null;

  // Edit game: the game is loaded each time the sheet opens, and the form starts from it.
  const [fetched, setFetched] = useState<{ id: string; game: Game | null }>();
  // Opened again: the form waits for the game as it is now. Shown with the last one, it would start again under the
  // player's hands when the new one arrives, and lose what they typed (COURTAL-336).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setFetched(undefined);
  }
  // A game of a series: what the edit changes. It starts on "Only this game" each time the sheet opens.
  const [scope, setScope] = useState<EditScope>("this");
  useEffect(() => {
    if (!edit || !open || !editId || !today) return;
    let current = true;
    browserApi()
      .GET("/api/v1/games/{gameId}", { params: { path: { gameId: editId } } })
      .then(({ data }) => {
        if (!current) return;
        if (data) dispatch({ type: "reset", state: stateFromGame(reference, data, today) });
        setFetched({ id: editId, game: data ?? null });
        setScope("this");
      })
      .catch(() => current && setFetched({ id: editId, game: null }));
    return () => {
      current = false;
    };
  }, [edit, open, editId, today, reference]);
  // undefined while loading, null when it could not be loaded.
  const edited = edit && fetched && fetched.id === editId ? fetched.game : undefined;
  const [teammates, setTeammates] = useState<Teammate[]>([]);
  const [busy, setBusy] = useState(false);

  // The organiser's name, main sport and city come from the shared user, so a main sport chosen on Home
  // is preselected here. Each time the sheet opens with the form untouched, it starts from them.
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;
  const firstName = me?.firstName ?? null;
  const mainSport = me?.mainSport;
  // "For a group" (COURTAL-161): the groups I organise, for a game of their sport.
  const myGroups = useMyGroups(open && !!me);
  const homeCity = me?.cityId;

  /** The choices the sheet was last opened with, once they are in the form. */
  const appliedPreset = useRef<string | undefined>(undefined);
  // What was filled in before a refresh, once it is known whose it is. The effects after this one wait for it.
  const userId = me?.id;
  const known = !!today && meState.status !== "loading";
  const restored = useRef(false);
  /** The form is the one they left, and says so until it is cleared or the game is made (COURTAL-423). */
  const [wasKept, setWasKept] = useState(false);
  useEffect(() => {
    if (edit || !open || !known || restored.current) return;
    restored.current = true;
    const kept = userId ? usableDraft(reference, readDraft(ORGANISE_DRAFT, userId), today) : null;
    if (!kept) return;
    touched.current = true;
    appliedPreset.current = kept.preset;
    dispatch({ type: "reset", state: kept.state });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- known only once the browser's storage is read
    setWasKept(true);
  }, [edit, open, known, userId, today, reference]);

  useEffect(() => {
    if (edit || !open || !mainSport || touched.current) return;
    const sport = mainSport === "all" ? undefined : mainSport;
    dispatch({ type: "reset", state: initialState(reference, sport, homeCity) });
  }, [edit, open, mainSport, homeCity, reference]);

  // Choices made where the sheet was opened from, such as Organise a game here on the venue sheet
  // (see preset.ts). They apply once each time the sheet opens with them.
  useEffect(() => {
    if (!open) {
      appliedPreset.current = undefined;
      return;
    }
    if (!edit && !known) return;
    const preset = parsePreset(presetParam);
    if (!preset || appliedPreset.current === presetParam) return;
    appliedPreset.current = presetParam;
    touched.current = true;
    const { venueId } = preset;
    const facts = venueId ? (knownVenue(venueId) ?? factsOf(reference, venueId)) : null;
    for (const action of presetActions(preset, facts && venueFacts(facts))) dispatch(action);
    // A venue the page has not seen yet, as after a reload: picked once the API gives it.
    if (venueId && !facts) {
      void loadVenue(venueId).then((venue) => {
        if (venue && appliedPreset.current === presetParam) {
          dispatch({ type: "venue", venueId, ...venueFacts(venue) });
        }
      });
    }
  }, [edit, open, known, presetParam, reference]);

  // Kept in this browser while it is filled in, and forgotten once the game is made or the form is cleared.
  useEffect(() => {
    if (edit || !userId || !restored.current) return;
    const draft: OrganiseDraft = { state, preset: open ? appliedPreset.current : undefined };
    keepDraft(ORGANISE_DRAFT, userId, touched.current && isFilledIn(reference, state) ? draft : null);
  }, [edit, userId, state, open, presetParam, reference]);

  const [clearing, setClearing] = useState(false);
  function clear() {
    setClearing(false);
    setWasKept(false);
    touched.current = false;
    const favourite = !mainSport || mainSport === "all" ? undefined : mainSport;
    dispatch({ type: "reset", state: initialState(reference, favourite, homeCity) });
    showToast(t.cleared);
  }

  // The people they played with, once the sheet opens.
  const loaded = useRef(false);
  useEffect(() => {
    if (!open || loaded.current) return;
    loaded.current = true;
    browserApi()
      .GET("/api/v1/me/played-with")
      .then(({ data }) => setTeammates(data ?? []))
      .catch(() => {});
  }, [open]);

  const cityNames = useMemo(
    () => Object.fromEntries(reference.cities.map((city) => [city.id, city.label])),
    [reference],
  );
  const week = today ? daysFrom(today, 7, language) : [];

  const sport = reference.sports.find((s) => s.id === state.sportId) ?? reference.sports[0];
  const fmt = formatOf(reference, state);
  const rows = rowsOf(reference, state);
  const free = freeSpots(reference, state);
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  const withPositions = positionsEnabled(reference, state);
  // How a series repeats changes with "This and the next ones", never for one game of it (COURTAL-92).
  const scoped = asksScope(edited);
  const noRepeat = hidesRepeat(edited, scope);
  const later = state.court === "find_later";
  const groupsForSport = (myGroups ?? []).filter(
    (group) => group.myRole === "organiser" && group.sportId === state.sportId,
  );

  // The court, at a venue that takes bookings in Courtal (COURTAL-277).
  const court = useGameCourt({
    open,
    state,
    game: edited,
    days: week.map((d) => d.date),
    signedIn: meState.status === "ready",
  });

  // How often a free time was tapped, so what was wrong with it goes away also when it is the same one again.
  const [picks, setPicks] = useState(0);

  const needs = missingIn(state);
  const missing: Missing<OrganisePart> = {};
  if (needs.venue) missing.venue = t.missingVenue;
  if (needs.day) missing.day = t.missingDay;
  if (needs.start) missing.start = t.missingStart;
  else if (court.noTime) missing.start = t.missingFree;
  else if (
    !court.on &&
    state.court !== "find_later" &&
    hasPassed(state.day, state.time, now) &&
    // A game that has started keeps its hour while something else in it is changed (COURTAL-419).
    !(edited?.startsAt && keepsStart(state, edited.startsAt))
  )
    missing.start = t.pastStart;
  if (needs.days) missing.days = t.missingDays;
  if (needs.times) missing.times = t.missingTimes;
  const steps = useFormSteps({
    // With the free times, the length comes before them, and a group has its own late time.
    order: partsOf(state, noRepeat).filter((part) => part !== "length" || !court.on || !state.groupId),
    missing,
    values: { ...partValues(state), start: `${state.time ?? ""}:${picks}` },
    active: open && (!edit || !!edited),
  });
  /** A 400 that names fields marks their parts, each with the API's message. */
  const refused = (problem: unknown) => {
    const errors = fieldErrors(problem, (field) => partOfField(field, state));
    // The form keeps the notes short, so what is refused in them is a phone number, an email or a link.
    if (errors.notes) errors.notes = t.notesContact;
    // The same for a place typed by hand, whose length the form limits too.
    if (fieldErrors(problem, (field) => (field === "customVenueName" ? "typed" : null)).typed && errors.venue)
      errors.venue = t.notesContact;
    if (errors.start && fieldErrors(problem, (field) => (/^courtBooking/.test(field) ? "court" : null)).court)
      errors.start = messages.booking.failed;
    if (steps.refuse(errors)) return true;
    // A name typed for a player: the form has no line for it.
    if (fieldErrors(problem, (field) => (/^namedPlayers.*\.name$/.test(field) ? "name" : null)).name) {
      showToast(t.playerNameContact);
      return true;
    }
    return false;
  };
  /** The game with its court. */
  const input = () => {
    const courtBooking = court.input();
    return {
      // A name that was typed without "Add" is meant too (COURTAL-428).
      ...toGameInput(reference, {
        ...reduce(state, { type: "confirmAdding" }),
        lengthMinutes: court.lengthMinutes,
      }),
      ...(courtBooking ? { courtBooking } : {}),
    };
  };
  /** The court could not be had, so there is no game either: said at the times, or as a message. */
  const courtRefused = (problem: unknown) => {
    const text = court.refused(problem, messages.booking);
    if (!text) return false;
    if (!court.on || !steps.refuse({ start: text })) showToast(text);
    return true;
  };
  const added = new Set(
    state.slots.flat().flatMap((s) => (s.kind === "friend" || s.kind === "joined" ? [s.userId] : [])),
  );
  const invitable = teammates.filter((p) => !added.has(p.userId));
  const positionLabel = (labelId: string) =>
    labelId === "player" ? t.players : (reference.positions[labelId]?.label ?? labelId);
  const firstPosition = reference.positions[fmt.positions[0].id]?.label ?? "";

  async function create() {
    if (busy || !steps.check() || court.loading) return;
    setBusy(true);
    const body = input();
    // Sent again as it was after no answer came, the game may be there already: the same key keeps it one.
    const of = JSON.stringify(body);
    if (requestKey.current?.of !== of) requestKey.current = { of, id: crypto.randomUUID() };
    try {
      const api = browserApi();
      const { data, error, response } = await api.POST("/api/v1/games", {
        body: { ...body, requestKey: requestKey.current.id },
        headers: await csrfHeaders(api),
      });
      if (data) {
        rememberGame(data);
        touched.current = false;
        requestKey.current = null;
        setWasKept(false);
        dispatch({ type: "reset", state: initialState(reference, state.sportId, state.cityId) });
        showToast(data.courtBooking ? t.createdWithCourt : t.created);
        court.done();
        // The Share sheet asks "Get told when people ask to join?" (COURTAL-80).
        offerPush("created", data.id);
        replaceSheet(`share:${data.id}`);
      } else if (!courtRefused(error) && (response.status !== 400 || !refused(error))) {
        showToast(response.status === 401 ? t.signIn : t.failed);
      }
    } catch {
      showToast(t.failed);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (busy || !editId || !edited || !steps.check() || court.loading) return;
    setBusy(true);
    try {
      const api = browserApi();
      const { data, error, response } = await api.PUT("/api/v1/games/{gameId}", {
        params: { path: { gameId: editId }, query: scoped ? { scope } : undefined },
        body: editInput(input(), edited, scope),
        headers: await csrfHeaders(api),
      });
      if (data) {
        // The Share sheet shows the game from here, so it must be the game as it is now.
        rememberGame(data);
        myGamesChanged();
        court.done();
        showToast(t.saved);
        // Back to the organiser sheet, which loads the game again.
        closeSheet();
      } else if ((error as Problem | undefined)?.type?.endsWith("/game-changed") && today) {
        // Changed on another device since the form was opened: it shows the game as it is now, to be saved again.
        const { data: now } = await api.GET("/api/v1/games/{gameId}", {
          params: { path: { gameId: editId } },
        });
        if (now) {
          const before = stateFromGame(reference, edited, today);
          dispatch({ type: "reset", state: rebased(state, before, stateFromGame(reference, now, today)) });
          setFetched({ id: editId, game: now });
        }
        showToast(now ? t.changedMeanwhile : t.saveFailed);
      } else if ((error as Problem | undefined)?.type?.endsWith("/spot-taken")) {
        showToast(t.spotTaken);
      } else if ((error as Problem | undefined)?.type?.endsWith("/game-cancelled")) {
        myGamesChanged();
        showToast(messages.gameSheet.gameCancelled);
      } else if (response.status === 409 && (error as Problem | undefined)?.type?.endsWith("/game-past")) {
        showToast(messages.gameSheet.gamePast);
      } else if (!courtRefused(error) && (response.status !== 400 || !refused(error))) {
        showToast(response.status === 401 ? t.signIn : t.saveFailed);
      }
    } catch {
      showToast(t.saveFailed);
    } finally {
      setBusy(false);
    }
  }

  function invite(person: Teammate) {
    if (firstFreeRow(reference, state) < 0) {
      showToast(t.noSpots);
      return;
    }
    act({ type: "invite", userId: person.userId, firstName: person.firstName });
    showToast(format(t.invited, { name: person.firstName }));
  }

  // Edit game before the form can show: still loading, not loaded, or a game the website cannot edit yet.
  if (edit && !edited) {
    return (
      <Sheet name={sheetName} title={t.editTitle} closeLabel={messages.sheet.close} height={95}>
        {edited === undefined ? null : <p className={styles.unavailable}>{t.loadFailed}</p>}
      </Sheet>
    );
  }

  return (
    <Sheet
      name={sheetName}
      title={edit ? t.editTitle : t.title}
      closeLabel={messages.sheet.close}
      height={95}
      footer={
        <>
          {open && state.court === "have" && !missing.start && (!edit || edited) ? (
            <SameTime
              day={state.day}
              time={state.time}
              lengthMinutes={court.lengthMinutes}
              exceptGameId={edited?.id}
              exceptBookingId={court.using?.id}
            />
          ) : null}
          <Button fullWidth disabled={busy} aria-busy={busy || undefined} onClick={edit ? save : create}>
            {court.picked?.priceRon != null && !(court.has && !court.moving)
              ? format(edit ? (court.has ? t.saveAndMove : t.saveAndBook) : t.createAndBook, {
                  price: price(court.picked.priceRon, messages.booking),
                })
              : edit
                ? t.save
                : t.create}
          </Button>
        </>
      }
    >
      {wasKept && !edit ? (
        <p className={styles.kept}>
          <span>{t.kept}</span>
          <button type="button" className={styles.keptClear} onClick={() => setClearing(true)}>
            {t.clearYes}
          </button>
        </p>
      ) : null}
      {scoped ? (
        <>
          <h3 id={`${id}-scope`} className={styles.label}>
            {t.scope}
          </h3>
          <SegmentedControl<EditScope>
            labelledBy={`${id}-scope`}
            options={[
              { value: "this", label: t.scopeThis },
              { value: "following", label: t.scopeFollowing },
            ]}
            value={scope}
            onChange={setScope}
          />
        </>
      ) : null}

      <h3 id={`${id}-sport`} className={styles.label}>
        {t.sport}
      </h3>
      <div className={styles.chipScroller} role="group" aria-labelledby={`${id}-sport`}>
        {reference.sports.map((s) => (
          <Chip key={s.id} pressed={s.id === sport.id} onClick={() => act({ type: "sport", sportId: s.id })}>
            {s.label}
          </Chip>
        ))}
      </div>

      <div className={`${styles.labelRow} ${styles.afterChips}`}>
        <h3 id={`${id}-format`} className={styles.label}>
          {t.format}
        </h3>
        <span className={styles.aside}>{format(t.playerCount, { count: total })}</span>
      </div>
      <SegmentedControl
        labelledBy={`${id}-format`}
        options={sport.formats.map((f) => ({ value: f.id, label: f.label }))}
        value={fmt.id}
        onChange={(formatId) => act({ type: "format", formatId })}
      />
      {hasPositionChoice(fmt) && (
        <SwitchRow
          className={styles.positions}
          title={t.positions}
          description={
            state.positionsOn
              ? format(t.positionsOn, { position: firstPosition.toLocaleLowerCase(language) })
              : t.positionsOff
          }
          checked={state.positionsOn}
          onChange={(on) => act({ type: "positions", on })}
        />
      )}

      <h3 id={`${id}-level`} className={styles.label}>
        {t.level}
      </h3>
      <SegmentedControl
        labelledBy={`${id}-level`}
        options={reference.levels.map((l) => ({ value: l.id, label: l.label }))}
        value={state.levelId}
        onChange={(levelId) => act({ type: "level", levelId })}
      />

      <div className={styles.labelRow}>
        <h3 className={styles.label}>{t.players}</h3>
        <span className={styles.aside}>{format(t.filled, { filled: filledCount(state), total })}</span>
      </div>
      <div className={styles.card}>
        {rows.map((row, r) => (
          <PlayerRow
            key={`${fmt.id}-${row.labelId}`}
            label={positionLabel(row.labelId)}
            total={row.total}
            spots={state.slots[r] ?? []}
            adding={state.adding === r}
            draft={state.draft}
            firstName={firstName}
            row={r}
            act={act}
          />
        ))}
      </div>
      <div aria-live="polite">
        {state.leftOut.length > 0 && (
          <p className={styles.hint}>
            {format(t.leftOut, {
              names: state.leftOut
                .map((spot) =>
                  spot.kind === "name" ? spot.name : spot.kind === "friend" ? spot.firstName : "",
                )
                .join(", "),
            })}
          </p>
        )}
      </div>
      {state.slots.flat().some((spot) => spot.kind === "joined") && (
        <p className={styles.hint}>{t.joinedKeep}</p>
      )}

      {invitable.length > 0 && (
        <>
          <h3 id={`${id}-played`} className={styles.smallLabel}>
            {t.playedWith}
          </h3>
          <div className={styles.chipScroller} role="group" aria-labelledby={`${id}-played`}>
            {invitable.map((person) => (
              <Chip key={person.userId} pressed={false} onClick={() => invite(person)}>
                {format(t.invite, { name: person.firstName })}
              </Chip>
            ))}
          </div>
        </>
      )}

      <h3 id={`${id}-where`} className={styles.label}>
        {t.where}
      </h3>
      <CityPicker
        labelledBy={`${id}-where`}
        cities={reference.cities}
        cityId={state.cityId}
        sub={state.cityId === (homeCity ?? "cluj") ? t.nearYou : t.otherCity}
        onPick={(cityId) => act({ type: "city", cityId })}
      />

      <h3 id={`${id}-court`} className={styles.label}>
        {t.court}
      </h3>
      <SegmentedControl
        labelledBy={`${id}-court`}
        options={[
          { value: "have", label: t.haveCourt },
          { value: "find_later", label: t.findLater },
        ]}
        value={state.court}
        onChange={(court) => act({ type: "court", court })}
      />

      {!later && groupsForSport.length ? (
        <div role="group" aria-labelledby={`${id}-group`}>
          <h3 id={`${id}-group`} className={styles.label}>
            {t.forGroup}
          </h3>
          <div className={styles.chipScroller}>
            {groupsForSport.map((group) => (
              <Chip
                key={group.id}
                pressed={state.groupId === group.id}
                onClick={() => act({ type: "group", groupId: state.groupId === group.id ? null : group.id })}
              >
                {group.name}
              </Chip>
            ))}
          </div>
        </div>
      ) : null}

      {later ? (
        <>
          <p className={styles.hint}>{t.laterHint}</p>
          <OldCourtChoice court={court} />
          <FormPart
            ref={steps.ref("days")}
            labelledBy={`${id}-days`}
            error={steps.error("days")}
            head={
              <h3 id={`${id}-days`} className={styles.label}>
                {t.days}
              </h3>
            }
          >
            <div className={styles.days}>
              {week.map((d) => (
                <DayButton
                  key={d.date}
                  weekday={d.initial}
                  day={d.day}
                  label={d.label}
                  pressed={state.days.includes(d.date)}
                  onClick={() => act({ type: "toggleDay", date: d.date })}
                />
              ))}
            </div>
          </FormPart>
          <FormPart
            ref={steps.ref("times")}
            labelledBy={`${id}-times`}
            locked={steps.locked("times")}
            lockedHint={t.daysFirst}
            error={steps.error("times")}
            head={
              <h3 id={`${id}-times`} className={styles.label}>
                {t.times}
              </h3>
            }
          >
            <div className={styles.tiles}>
              {reference.timeWindows.map((w) => (
                <TimeTile
                  key={w.id}
                  className={w.id === "anytime" ? styles.wideTile : undefined}
                  title={w.label}
                  detail={w.hours}
                  pressed={state.windows.includes(w.id)}
                  onClick={() => act({ type: "toggleWindow", windowId: w.id })}
                />
              ))}
            </div>
          </FormPart>
        </>
      ) : (
        <>
          <p className={styles.hint}>{t.haveHint}</p>
          <FormPart
            ref={steps.ref("venue")}
            labelledBy={`${id}-venue`}
            error={steps.error("venue")}
            lineId={`${id}-venue-line`}
            head={
              <h3 id={`${id}-venue`} className={styles.label}>
                {t.venue}
              </h3>
            }
          >
            <VenueMap
              open={open}
              cityId={state.cityId}
              sportId={state.sportId}
              chosenId={state.venueId}
              onPick={(venue) => act({ type: "venue", venueId: venue.id, ...venueFacts(venue) })}
            />
            <VenueSearch
              cityId={state.cityId}
              cities={cityNames}
              sportId={state.sportId}
              text={state.venueText}
              venueId={state.venueId}
              invalid={steps.error("venue") !== null}
              describedBy={steps.error("venue") ? `${id}-venue-line` : undefined}
              onType={(value) => act({ type: "venueText", value })}
              onPick={(venue) => act({ type: "venue", venueId: venue.id, ...venueFacts(venue) })}
            />
            <CourtChoice court={court} state={state} act={act} edit={!!edit} />
          </FormPart>

          <FormPart
            ref={steps.ref("day")}
            labelledBy={`${id}-day`}
            locked={steps.locked("day")}
            lockedHint={t.venueFirst}
            error={steps.error("day")}
            head={
              <h3 id={`${id}-day`} className={styles.label}>
                {t.day}
              </h3>
            }
          >
            <div className={styles.days}>
              {week.map((d) => (
                <DayButton
                  key={d.date}
                  weekday={d.initial}
                  day={d.day}
                  label={d.label}
                  pressed={state.day === d.date}
                  onClick={() => act({ type: "day", date: d.date })}
                />
              ))}
            </div>
          </FormPart>

          <FormPart
            ref={steps.ref("start")}
            labelledBy={`${id}-start`}
            locked={steps.locked("start")}
            lockedHint={t.dayFirst}
            error={steps.error("start")}
            head={
              <h3 id={`${id}-start`} className={styles.label}>
                {t.start}
              </h3>
            }
          >
            {court.on ? (
              <FreeTimes court={court} state={state} act={act} onPicked={() => setPicks(picks + 1)} />
            ) : (
              <>
                <StartTimes day={state.day} time={state.time} now={now} act={act} />
                <div className={styles.minutes}>
                  <span id={`${id}-minutes`} className={styles.hintLabel}>
                    {t.minutes}
                  </span>
                  <SegmentedControl
                    className={styles.minutesControl}
                    labelledBy={`${id}-minutes`}
                    options={[
                      { value: "00", label: ":00" },
                      { value: "30", label: ":30" },
                    ]}
                    value={(state.time?.split(":")[1] ?? "00") as "00" | "30"}
                    onChange={(minutes) => act({ type: "minutes", minutes })}
                  />
                </div>
              </>
            )}
          </FormPart>

          {court.on && state.groupId ? null : (
            <FormPart
              ref={steps.ref("length")}
              labelledBy={`${id}-length`}
              locked={steps.locked("length")}
              lockedHint={t.startFirst}
              error={steps.error("length")}
              head={
                <h3 id={`${id}-length`} className={styles.label}>
                  {court.on ? t.lateCancel : t.length}
                </h3>
              }
            >
              {court.on ? null : (
                <SegmentedControl
                  labelledBy={`${id}-length`}
                  options={LENGTHS.map((m) => ({
                    value: String(m),
                    label: format(t.lengthOption, { minutes: m }),
                  }))}
                  value={String(state.lengthMinutes)}
                  onChange={(m) =>
                    act({ type: "length", minutes: Number(m) as OrganiseState["lengthMinutes"] })
                  }
                />
              )}
              {/* A group's game uses the group's late time (COURTAL-192). */}
              {state.groupId ? null : (
                <>
                  {court.on ? null : (
                    <p id={`${id}-late`} className={`${styles.hintLabel} ${styles.lateLabel}`}>
                      {t.lateCancel}
                    </p>
                  )}
                  <div
                    className={styles.lateChips}
                    role="group"
                    aria-labelledby={court.on ? `${id}-length` : `${id}-late`}
                  >
                    {[null, ...LATE_HOURS].map((hours) => (
                      <Chip
                        key={hours ?? "none"}
                        pressed={state.lateCancelHours === hours}
                        onClick={() => act({ type: "lateCancel", hours })}
                      >
                        {hours === null ? t.lateNone : format(t.lateHours, { hours })}
                      </Chip>
                    ))}
                  </div>
                  <p className={styles.repeatLine}>
                    {state.lateCancelHours === null
                      ? t.lateNoneLine
                      : format(t.lateLine, { hours: state.lateCancelHours })}
                  </p>
                </>
              )}
            </FormPart>
          )}

          {noRepeat ? null : (
            <FormPart
              ref={steps.ref("repeat")}
              labelledBy={`${id}-repeat`}
              locked={steps.locked("repeat")}
              lockedHint={t.startFirst}
              error={steps.error("repeat")}
              head={
                <h3 id={`${id}-repeat`} className={styles.label}>
                  {t.repeat}
                </h3>
              }
            >
              <SegmentedControl
                labelledBy={`${id}-repeat`}
                options={REPEATS.map((r) => ({ value: r, label: t[r] }))}
                value={state.repeat}
                onChange={(repeat) => act({ type: "repeat", repeat })}
              />
              {state.repeat !== "once" && (
                <p className={styles.repeatLine}>
                  {state.day && state.time
                    ? format(repeatLine(state.repeat, state.groupId !== null, t), {
                        weekday: weekdayOf(state.day, language),
                        time: state.time,
                      })
                    : t.pickDay}
                </p>
              )}
              {state.repeat !== "once" && (court.on || court.using) ? (
                <p className={styles.repeatLine}>{t.courtOnce}</p>
              ) : null}
            </FormPart>
          )}
        </>
      )}

      <FormPart
        ref={steps.ref("join")}
        labelledBy={`${id}-join`}
        locked={steps.locked("join")}
        lockedHint={later ? t.timesFirst : t.startFirst}
        error={steps.error("join")}
        head={
          <h3 id={`${id}-join`} className={styles.label}>
            {t.whoCanJoin}
          </h3>
        }
      >
        <div className={styles.card}>
          <SwitchRow
            className={styles.cardSwitch}
            title={t.openToEveryone}
            description={state.openToEveryone ? (later ? t.openOnLater : t.openOn) : t.openOff}
            checked={state.openToEveryone}
            onChange={(on) => act({ type: "openToEveryone", on })}
          />
          {state.openToEveryone && free.some((spots) => spots > 0) && (
            <div role="group" aria-labelledby={`${id}-open`}>
              <p id={`${id}-open`} className={styles.openLabel}>
                {t.openTheseSpots}
              </p>
              {rows.map((row, r) =>
                free[r] > 0 ? (
                  <CheckboxRow
                    key={`${fmt.id}-${row.labelId}`}
                    className={styles.cardRow}
                    label={withPositions ? positionLabel(row.labelId) : t.openSpots}
                    detail={plural(
                      free[r],
                      { one: t.leftOne, other: t.leftOther, many: t.leftMany },
                      language,
                    )}
                    checked={!state.closedRows.includes(r)}
                    onChange={() => act({ type: "toggleOpenRow", row: r })}
                  />
                ) : null,
              )}
            </div>
          )}
          <SwitchRow
            className={`${styles.cardSwitch} ${styles.divided}`}
            title={t.approve}
            description={state.linkJoin === "instant" ? t.approveOn : t.approveOff}
            checked={state.linkJoin === "instant"}
            onChange={(on) => act({ type: "linkJoin", linkJoin: on ? "instant" : "approval" })}
          />
        </div>
      </FormPart>

      {/* Optional, and never greyed out: it does not wait for anything (COURTAL-214). */}
      <FormPart
        ref={steps.ref("notes")}
        labelledBy={`${id}-notes`}
        error={steps.error("notes")}
        lineId={`${id}-notes-line`}
        head={
          <h3 id={`${id}-notes`} className={styles.label}>
            {t.notes}
          </h3>
        }
      >
        <TextArea
          label={t.notes}
          hideLabel
          rows={3}
          maxLength={MAX_NOTES}
          placeholder={t[notesExampleOf(state.sportId)]}
          aria-invalid={steps.error("notes") ? true : undefined}
          aria-describedby={`${steps.error("notes") ? `${id}-notes-line ` : ""}${id}-notes-hint`}
          value={state.notes}
          onChange={(event) => act({ type: "notes", value: event.target.value })}
        />
        <p id={`${id}-notes-hint`} className={styles.notesHint}>
          {t.notesHint}
        </p>
      </FormPart>

      {/* The form keeps what you fill in, so there is a way to start from an empty one (COURTAL-319). */}
      {!edit && isFilledIn(reference, state) ? (
        <button type="button" className={styles.clear} onClick={() => setClearing(true)}>
          {t.clear}
        </button>
      ) : null}
      <ConfirmDialog
        open={clearing}
        title={t.clearTitle}
        body={t.clearBody}
        cancelLabel={t.clearKeep}
        confirmLabel={t.clearYes}
        onCancel={() => setClearing(false)}
        onConfirm={clear}
      />
    </Sheet>
  );
}

/** Under the venue, when it takes bookings in Courtal: whether the court is booked with the game (COURTAL-277). */
function CourtChoice({
  court,
  state,
  act,
  edit,
}: {
  court: GameCourt;
  state: OrganiseState;
  act: Act;
  edit: boolean;
}) {
  const messages = useMessages();
  const t = messages.organise;
  const language = useLanguage();
  const id = useId();
  const { using } = court;
  return (
    <>
      {court.offered ? (
        <div className={`${styles.card} ${styles.courtCard}`}>
          <SwitchRow
            className={styles.cardSwitch}
            title={court.has ? t.moveCourt : t.bookCourt}
            description={
              state.bookCourt
                ? court.has
                  ? t.moveCourtOn
                  : t.bookCourtOn
                : court.has
                  ? t.moveCourtOff
                  : using
                    ? format(t.usesBooking, { court: using.courtName })
                    : edit
                      ? t.bookCourtNone
                      : t.bookCourtOff
            }
            checked={state.bookCourt}
            onChange={(on) => act({ type: "bookCourt", on })}
          />
        </div>
      ) : null}
      {court.mine.length ? (
        <>
          <h4 id={`${id}-mine`} className={styles.smallLabel}>
            {t.yourBookings}
          </h4>
          <div className={styles.chipScroller} role="group" aria-labelledby={`${id}-mine`}>
            {court.mine.map((booking) => {
              const { day, time, lengthMinutes } = whenOf(booking);
              return (
                <Chip
                  key={booking.id}
                  pressed={using?.id === booking.id}
                  onClick={() =>
                    act({
                      type: "slot",
                      day,
                      time,
                      lengthMinutes: lengthMinutes as OrganiseState["lengthMinutes"],
                      bookCourt: false,
                    })
                  }
                >
                  {`${longDate(day, language)}, ${span(booking)}`}
                </Chip>
              );
            })}
          </div>
        </>
      ) : null}
      <OldCourtChoice court={court} />
    </>
  );
}

/** An edited game that leaves its court behind: keep the booking, or cancel it. */
function OldCourtChoice({ court }: { court: GameCourt }) {
  const t = useMessages().organise;
  const language = useLanguage();
  const id = useId();
  if (!court.leaving || !court.has) return null;
  return (
    <div className={styles.oldCourt}>
      <h4 id={`${id}-old`} className={styles.smallLabel}>
        {t.oldCourt}
      </h4>
      <p className={styles.repeatLine}>
        {`${court.has.courtName}, ${longDate(whenOf(court.has).day, language)}, ${span(court.has)}`}
      </p>
      <SegmentedControl<OldCourt>
        labelledBy={`${id}-old`}
        options={[
          { value: "leave", label: t.oldKeep },
          { value: "cancel", label: t.oldCancel },
        ]}
        value={court.old}
        onChange={court.setOld}
      />
    </div>
  );
}

/** "Start" when the court is booked with the game: how long, then the venue's free times with their prices. */
function FreeTimes({
  court,
  state,
  act,
  onPicked,
}: {
  court: GameCourt;
  state: OrganiseState;
  act: Act;
  onPicked: () => void;
}) {
  const messages = useMessages();
  const t = messages.organise;
  return (
    <>
      {court.lengths.length > 1 ? (
        <SegmentedControl
          label={t.length}
          options={court.lengths.map((m) => ({
            value: String(m),
            label: format(t.lengthOption, { minutes: m }),
          }))}
          value={String(court.lengthMinutes)}
          onChange={(m) => act({ type: "length", minutes: Number(m) as OrganiseState["lengthMinutes"] })}
        />
      ) : null}
      {state.day ? (
        <TimesList
          times={court.times}
          picked={court.picked}
          onPick={(time) => {
            onPicked();
            act({
              type: "slot",
              day: state.day!,
              time: bucharestTime(time.startsAt),
              lengthMinutes: court.lengthMinutes,
              bookCourt: true,
            });
          }}
        />
      ) : null}
      <p className={styles.repeatLine}>{messages.booking.payThere}</p>
    </>
  );
}

type Act = (action: Parameters<ReturnType<typeof makeReducer>>[1]) => void;

/** One row of "Players": the position, "filled of total", and a circle per spot. */
function PlayerRow({
  label,
  total,
  spots,
  adding,
  draft,
  firstName,
  row,
  act,
}: {
  label: string;
  total: number;
  spots: OrganiseState["slots"][number];
  adding: boolean;
  draft: string;
  firstName: string | null;
  row: number;
  act: Act;
}) {
  const t = useMessages().organise;
  const id = useId();
  return (
    <div className={styles.playerRow} role="group" aria-labelledby={`${id}-label`}>
      <div className={styles.playerHead}>
        <span id={`${id}-label`} className={styles.playerLabel}>
          {label}
        </span>
        <span className={styles.aside}>{format(t.rowCount, { filled: spots.length, total })}</span>
      </div>
      <div className={styles.spots}>
        {Array.from({ length: total }, (_, j) => {
          const spot = spots[j];
          if (spot?.kind === "you") {
            return (
              <span key={j} className={styles.spot} role="img" aria-label={t.you}>
                <span className={`${styles.circle} ${styles.you}`}>
                  {firstName ? Array.from(firstName)[0]?.toLocaleUpperCase("ro") : ""}
                </span>
              </span>
            );
          }
          if (spot?.kind === "joined") {
            // Theirs, so there is nothing to tap.
            return (
              <span key={j} className={styles.spot} role="img" aria-label={spot.firstName}>
                <span className={`${styles.circle} ${styles.taken}`}>
                  {Array.from(spot.firstName)[0]?.toLocaleUpperCase("ro")}
                </span>
              </span>
            );
          }
          if (spot) {
            const name = spot.kind === "name" ? spot.name : spot.firstName;
            return (
              <button
                key={j}
                type="button"
                className={styles.spot}
                aria-label={format(t.remove, { name })}
                onClick={() => act({ type: "remove", row, index: j })}
              >
                <span className={`${styles.circle} ${styles.taken}`} aria-hidden="true">
                  {Array.from(name)[0]?.toLocaleUpperCase("ro")}
                </span>
              </button>
            );
          }
          const active = adding && j === spots.length;
          return (
            <button
              key={j}
              type="button"
              className={styles.spot}
              aria-label={t.addPlayer}
              aria-expanded={j === spots.length ? adding : undefined}
              onClick={() => act({ type: "startAdding", row })}
            >
              <span
                className={`${styles.circle} ${active ? styles.addActive : styles.add}`}
                aria-hidden="true"
              >
                +
              </span>
            </button>
          );
        })}
      </div>
      {adding && (
        <form
          className={styles.addForm}
          onSubmit={(event) => {
            event.preventDefault();
            act({ type: "confirmAdding" });
          }}
        >
          <input
            className={styles.nameInput}
            aria-label={t.playerName}
            placeholder={t.namePlaceholder}
            enterKeyHint="done"
            autoComplete="off"
            maxLength={60}
            // The field opens because the organiser tapped + to type a name.
            autoFocus
            value={draft}
            onChange={(event) => act({ type: "draft", value: event.target.value })}
          />
          <button type="submit" className={styles.addButton}>
            {t.add}
          </button>
        </form>
      )}
      {adding && isShortened(draft) && (
        <p className={styles.hint} aria-live="polite">
          {format(t.playerNameShown, { name: publicName(draft) })}
        </p>
      )}
    </div>
  );
}

/** What the form keeps of a venue that was picked. */
const venueFacts = ({ name, cityId, sportIds }: VenueFacts): VenueFacts => ({ name, cityId, sportIds });

/**
 * "Where": the city, which opens the place search (decision D5, COURTAL-140) in place of the prototype's
 * list of six cities. "Use my location" sets the player's place and picks its city; a town or commune
 * found in the search picks its city for this form only. The Find a match sheet uses it too, with `once`:
 * there "Use my location" keeps nothing either.
 */
export function CityPicker({
  labelledBy,
  cities,
  cityId,
  sub,
  once = false,
  onPick,
}: {
  labelledBy: string;
  cities: OrganiseReference["cities"];
  cityId: string;
  sub: string;
  once?: boolean;
  /** `location` is the device's, when the city was found from it. */
  onPick: (cityId: string, location?: { lat: number; lng: number }) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const seed = useMemo(() => Object.fromEntries(cities.map((c) => [c.id, c.label])), [cities]);
  const label = useCityName(cityId, seed);
  return (
    <div className={styles.card}>
      <button
        type="button"
        className={styles.cityButton}
        aria-expanded={expanded}
        aria-controls={panelId}
        aria-describedby={labelledBy}
        onClick={() => setExpanded(!expanded)}
      >
        <span className={styles.pin} aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24">
            <path
              d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
            <circle cx="12" cy="9.5" r="2.5" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
        </span>
        <span className={styles.cityText}>
          <span className={styles.cityName}>{label}</span>
          <span className={styles.citySub}>{sub}</span>
        </span>
        <svg
          className={styles.chevron}
          data-open={expanded || undefined}
          width="16"
          height="16"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            d="m6 9 6 6 6-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {expanded && (
        <div id={panelId} className={styles.cityPanel}>
          <PlaceSearch
            mode={once ? "once" : "choose"}
            autoFocus
            onPicked={(place, location) => {
              onPick(place.cityId, location);
              setExpanded(false);
            }}
          />
        </div>
      )}
    </div>
  );
}

/** "Start": a tile per hour from 06:00 to 23:00. The chosen hour shows the chosen minutes. Hours that passed are off. */
function StartTimes({
  day,
  time,
  now,
  act,
}: {
  day: string | null;
  time: string | null;
  now: Now | null;
  act: Act;
}) {
  const [hour, minutes = "00"] = time ? time.split(":") : [];
  return (
    <div className={styles.times}>
      {HOURS.map((h) => {
        const on = hour !== undefined && Number(hour) === h;
        return (
          <Chip
            key={h}
            className={styles.timeChip}
            pressed={on}
            disabled={hasPassed(day, `${pad(h)}:30`, now)}
            onClick={() => {
              act({ type: "hour", hour: h });
              // Half of this hour is over: only the other half can be picked.
              if (hasPassed(day, `${pad(h)}:${minutes}`, now)) act({ type: "minutes", minutes: "30" });
            }}
          >
            {`${pad(h)}:${on ? minutes : "00"}`}
          </Chip>
        );
      })}
    </div>
  );
}

/** The line under Repeats: a group's members sign up each time (COURTAL-161), others get the invite (D8). */
function repeatLine(
  repeat: "weekly" | "biweekly" | string,
  forGroup: boolean,
  t: Messages["organise"],
): string {
  if (forGroup) return repeat === "weekly" ? t.repeatWeeklyGroup : t.repeatBiweeklyGroup;
  return repeat === "weekly" ? t.repeatWeekly : t.repeatBiweekly;
}
