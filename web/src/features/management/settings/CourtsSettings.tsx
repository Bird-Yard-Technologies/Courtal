"use client";

import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type SyntheticEvent,
} from "react";

import { ConfirmDialog } from "@/components/chrome/ConfirmDialog";
import { format } from "@/i18n";
import { plural } from "@/features/games/card";
import { useLanguage, useMessages } from "@/i18n/client";

import { closing, Button, IconButton, ListField, Notice, TextField, type NoticeContent } from "../ui";
import { merged } from "../merge";
import { loadVenue } from "../venue";
import { useChangeVenue, useVenue } from "../venue-context";
import { CourtPicture } from "./CourtPicture";
import {
  draftOf,
  firstCourt,
  hasHourPrices,
  hasName,
  inputOf,
  moved,
  nextName,
  surfacesFor,
  withSport,
  type Court,
  type CourtDraft,
  type CourtInput,
  type Surface,
} from "./courts";
import { hoursFit, hoursText } from "./hours";
import { HoursEditor } from "./HoursEditor";
import { MoveButtons } from "./MoveButtons";
import { BookingLinks, Outside, type BookingsOutside } from "./Outside";
import { addCourt, removeCourt, saveCourt, saveOrder } from "./save";
import styles from "./settings.module.css";

/** How many of the bookings that keep a court are listed. */
const SHOWN_COMING = 5;

export type SportOption = { id: string; label: string };

/**
 * The venue's courts (designs 9 to 11, COURTAL-241). "Adaugă teren" copies the last one and saves it at once, so a
 * court is in the calendar after one click; its row then opens, to change what is different.
 *
 * The design has no place for a court's sport and whether it is covered: they are the small line under its name, and
 * two more fields in the open row.
 */
export function CourtsSettings({ sports }: { sports: SportOption[] }) {
  const messages = useMessages();
  const t = messages.venueSettings;
  const language = useLanguage();
  const venue = useVenue();
  const change = useChangeVenue();
  const { courts } = venue;
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  /** The bookings the problem with this text is about. */
  const [coming, setComing] = useState<(BookingsOutside & { text: string }) | null>(null);
  const [outside, setOutside] = useState<BookingsOutside | null>(null);
  const [notice, setNotice] = useState<NoticeContent | null>(null);
  const notices = useRef(0);
  const list = useRef<HTMLUListElement>(null);
  const add = useRef<HTMLButtonElement>(null);
  /** The court that was just added and not saved yet: "Renunță" on its row takes it back (COURTAL-378). */
  const [fresh, setFresh] = useState<string | null>(null);
  const open = useRef<FormHandle>(null);

  const setCourts = (edit: (courts: Court[]) => Court[]) =>
    change((now) => ({ ...now, courts: edit(now.courts) }));

  function say(message: string, undo?: NoticeContent["undo"]) {
    notices.current += 1;
    setNotice({ id: notices.current, message, undo });
  }

  /** Closes the open row, and leaves the keyboard on its pen. */
  function close(court: Court) {
    setEditing(null);
    requestAnimationFrame(() =>
      list.current?.querySelector<HTMLElement>(`[data-court="${court.id}"] button`)?.focus(),
    );
  }

  async function run<T>(call: () => Promise<T>): Promise<T | null> {
    if (busy) return null;
    setBusy(true);
    setProblem("");
    try {
      return await call();
    } finally {
      setBusy(false);
    }
  }

  async function takeBack(court: Court) {
    const outcome = await removeCourt(court.id);
    if (outcome.status === "done" || outcome.status === "changed") {
      setEditing((now) => (now === court.id ? null : now));
      setCourts((now) => now.filter(({ id }) => id !== court.id));
      setNotice(null);
      add.current?.focus();
    } else if (outcome.status === "coming") showComing(court, outcome.coming);
    else setProblem(messages.management.actionFailed);
  }

  /** The court cannot go yet: how many bookings are in the way, and the first of them. */
  function showComing(court: Court, { count: n, bookings }: BookingsOutside) {
    const text = format(plural(n, { one: t.comingOne, other: t.comingOther, many: t.comingMany }, language), {
      court: court.name,
      n,
    });
    setProblem(text);
    setComing({ text, count: n, bookings: bookings.slice(0, SHOWN_COMING) });
  }

  function added(court: Court) {
    setCourts((now) => [...now, court]);
    say(format(t.added, { court: court.name }), { label: t.undo, onUndo: () => void takeBack(court) });
  }

  /** A colleague saved or removed this court meanwhile (COURTAL-376). What was typed stays, on the court as it is now. */
  async function showNewer(court: Court) {
    const answer = await run(loadVenue);
    if (answer?.status !== "ready") return setProblem(messages.management.actionFailed);
    const { courts: newer } = answer.venue;
    setCourts(() => newer);
    if (newer.some(({ id }) => id === court.id)) return setProblem(messages.management.savedMeanwhile);
    setEditing(null);
    setProblem(format(t.removedMeanwhile, { court: court.name }));
  }

  /** Saves the open row before another one opens, so nothing that was typed is lost. */
  const leave = async () => (open.current ? open.current.save() : true);

  async function addNext() {
    if (!(await leave())) return;
    const last = courts[courts.length - 1];
    const { sportIds, surface, indoor, pricePerHourRon, openingHours } = last;
    const outcome = await run(() =>
      addCourt({
        name: nextName(courts, (n) => format(t.courtName, { n })),
        sportIds,
        surface,
        indoor,
        pricePerHourRon,
        openingHours,
      }),
    );
    if (outcome?.status === "done") {
      added(outcome.value);
      setEditing(outcome.value.id);
      setFresh(outcome.value.id);
    } else if (outcome) setProblem(messages.management.actionFailed);
  }

  async function reorder(index: number, by: -1 | 1) {
    const before = courts;
    const after = moved(courts, index, by);
    setCourts(() => after);
    const outcome = await run(() => saveOrder(after.map(({ id }) => id)));
    if (outcome?.status !== "done") {
      setCourts(() => before);
      setProblem(messages.management.actionFailed);
    }
  }

  if (courts.length === 0) {
    return (
      <>
        <p className={styles.lead}>{t.firstCourt}</p>
        <div className={styles.list}>
          <CourtForm
            initial={firstCourt(format(t.courtName, { n: 1 }))}
            sports={sports}
            focus="price"
            busy={busy}
            problem={problem}
            onSave={async (input) => {
              const outcome = await run(() => addCourt(input));
              if (outcome?.status === "done") added(outcome.value);
              else if (outcome) setProblem(messages.management.actionFailed);
              return outcome?.status === "done";
            }}
          />
        </div>
        <Notice notice={notice} onClose={(id) => setNotice(closing(id))} />
      </>
    );
  }

  const inTheWay =
    coming && coming.text === problem && coming.bookings.length > 0 ? (
      <div className={styles.coming}>
        <BookingLinks count={coming.count} bookings={coming.bookings} />
      </div>
    ) : null;

  return (
    <>
      <ul ref={list} className={styles.list}>
        {courts.map((court, index) =>
          editing === court.id ? (
            <li key={court.id}>
              <CourtForm
                ref={open}
                initial={draftOf(court)}
                others={courts.filter(({ id }) => id !== court.id)}
                sports={sports}
                focus="name"
                busy={busy}
                problem={problem}
                inTheWay={inTheWay}
                hourPrices={hasHourPrices(venue, court.id)}
                position={{ first: index === 0, last: index === courts.length - 1 }}
                onMove={(by) => reorder(index, by)}
                onClose={() => {
                  setProblem("");
                  setFresh(null);
                  close(court);
                }}
                onCancel={() => {
                  setProblem("");
                  if (fresh === court.id) void run(() => takeBack(court));
                  else close(court);
                }}
                onSave={async (input) => {
                  const outcome = await run(() => saveCourt(court.id, input));
                  if (outcome?.status === "done") {
                    const { court: saved, outside: left } = outcome.value;
                    setFresh(null);
                    setCourts((now) => now.map((one) => (one.id === saved.id ? saved : one)));
                    setOutside(left.count > 0 ? left : null);
                    say(messages.management.changesSaved);
                  } else if (outcome?.status === "changed") await showNewer(court);
                  else if (outcome) setProblem(messages.management.actionFailed);
                  return outcome?.status === "done";
                }}
                onRemove={async () => {
                  const outcome = await run(() => removeCourt(court.id));
                  if (outcome?.status === "done" || outcome?.status === "changed") {
                    setEditing(null);
                    setCourts((now) => now.filter(({ id }) => id !== court.id));
                    say(format(t.removed, { court: court.name }));
                    add.current?.focus();
                  } else if (outcome?.status === "coming") showComing(court, outcome.coming);
                  else if (outcome) setProblem(messages.management.actionFailed);
                }}
              />
            </li>
          ) : (
            <CourtRow
              key={court.id}
              court={court}
              sports={sports}
              onEdit={async () => {
                if (!(await leave())) return;
                setProblem("");
                setFresh(null);
                setEditing(court.id);
              }}
            />
          ),
        )}
      </ul>
      <p role="alert" className={styles.problem}>
        {editing === null ? problem : ""}
      </p>
      {editing === null && inTheWay}
      <Button
        ref={add}
        variant="primary"
        size="large"
        icon="plus"
        aria-busy={busy || undefined}
        onClick={() => void addNext()}
      >
        {t.addCourt}
      </Button>
      {outside && <Outside outside={outside} onClose={() => setOutside(null)} />}
      <Notice notice={notice} onClose={(id) => setNotice(closing(id))} />
    </>
  );
}

function CourtRow({
  court,
  sports,
  onEdit,
}: {
  court: Court;
  sports: SportOption[];
  onEdit: () => Promise<void>;
}) {
  const messages = useMessages();
  const t = messages.venueSettings;
  const venue = useVenue();
  const names = court.sportIds.map((id) => sports.find((sport) => sport.id === id)?.label ?? id);
  const covered = court.indoor === null ? [] : [court.indoor ? t.covered : t.open];
  const hours = hoursText((court.openingHours ?? venue.openingHours).days, {
    closed: t.closed,
    differs: t.differs,
  });
  return (
    <li data-court={court.id} className={styles.court}>
      <CourtPicture sportId={court.sportIds[0]} surface={court.surface} />
      <div className={styles.name}>
        <h2>{court.name}</h2>
        <span>{[...names, ...covered].join(", ")}</span>
      </div>
      <span>{court.surface ? t.surfaces[court.surface] : ""}</span>
      <span>{hours}</span>
      <span>
        {hasHourPrices(venue, court.id) ? (
          t.byHour
        ) : (
          <>
            <b>{format(messages.management.lei, { n: court.pricePerHourRon })}</b> {t.perHour}
          </>
        )}
      </span>
      <IconButton
        icon="pen"
        label={format(t.editCourt, { court: court.name })}
        onClick={() => void onEdit()}
      />
    </li>
  );
}

/** Saves what was typed. False when it could not be, and the form says why. */
type FormHandle = { save: () => Promise<boolean> };

/** A court's row while it is changed. Enter saves and Escape leaves it as it was. */
function CourtForm({
  ref,
  initial,
  others = [],
  sports,
  focus,
  busy,
  problem,
  inTheWay,
  hourPrices,
  position,
  onMove,
  onSave,
  onClose,
  onCancel,
  onRemove,
}: {
  ref?: Ref<FormHandle>;
  initial: CourtDraft;
  /** The venue's other courts, whose names it cannot have. */
  others?: Court[];
  sports: SportOption[];
  /** Where typing starts. */
  focus: "name" | "price";
  busy: boolean;
  problem: string;
  /** The bookings the problem is about, under it. */
  inTheWay?: ReactNode;
  /** The court has prices by hour, set for the whole venue. */
  hourPrices?: boolean;
  position?: { first: boolean; last: boolean };
  onMove?: (by: -1 | 1) => Promise<void>;
  /** False when it was not saved. */
  onSave: (input: CourtInput) => Promise<boolean>;
  /** Not for the very first court: there is no row to go back to. */
  /** Once it is saved, or nothing was changed. */
  onClose?: () => void;
  /** "Renunță" and Escape. */
  onCancel?: () => void;
  onRemove?: () => Promise<void>;
}) {
  const messages = useMessages();
  const t = messages.venueSettings;
  const venue = useVenue();
  const [draft, setDraft] = useState(initial);
  /** What the draft started from. Another one: a colleague changed the court meanwhile. */
  const [read, setRead] = useState(initial);
  if (JSON.stringify(read) !== JSON.stringify(initial)) {
    setRead(initial);
    setDraft(merged(read, draft, initial));
  }
  const [missing, setMissing] = useState<("name" | "price")[]>([]);
  /** The name another court has, which was turned down. */
  const [taken, setTaken] = useState("");
  const [removing, setRemoving] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const set = (next: Partial<CourtDraft>) => setDraft((now) => ({ ...now, ...next }));

  // The name is marked, so typing replaces it.
  useEffect(() => {
    const input = form.current?.querySelector<HTMLInputElement>(`input[name="${focus}"]`);
    input?.focus();
    if (focus === "name") input?.select();
  }, [focus]);

  async function save(): Promise<boolean> {
    if (onClose && JSON.stringify(draft) === JSON.stringify(initial)) return true;
    const input = inputOf(draft);
    if ("missing" in input) {
      setMissing(input.missing);
      form.current?.querySelector<HTMLInputElement>(`input[name="${input.missing[0]}"]`)?.focus();
      return false;
    }
    setMissing([]);
    if (input.openingHours && !hoursFit(input.openingHours.days)) {
      // The hours already say what is wrong.
      form.current?.querySelector<HTMLElement>('select[aria-invalid="true"]')?.focus();
      return false;
    }
    if (hasName(others, input.name)) {
      setTaken(input.name);
      form.current?.querySelector<HTMLInputElement>('input[name="name"]')?.focus();
      return false;
    }
    return onSave(input);
  }
  useImperativeHandle(ref, () => ({ save }));

  async function submit(event: SyntheticEvent) {
    event.preventDefault();
    if (await save()) onClose?.();
  }

  const [sportId] = draft.sportIds;
  const offered = surfacesFor(sportId);
  const surfaces: (Surface | "")[] = !draft.surface
    ? ["", ...offered]
    : offered.includes(draft.surface)
      ? offered
      : [draft.surface, ...offered];
  // A court with several sports from before keeps them until another one is chosen.
  const several = draft.sportIds.length > 1;
  const sportOptions = sports.map(({ id, label }) => ({ value: id, label }));
  if (several) {
    const names = draft.sportIds.map((id) => sports.find((sport) => sport.id === id)?.label ?? id);
    sportOptions.unshift({ value: "", label: names.join(", ") });
  }
  const venueHours = hoursText(venue.openingHours.days, { closed: t.closed, differs: t.differs });

  return (
    <form
      ref={form}
      className={styles.form}
      noValidate
      onSubmit={(event) => void submit(event)}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing && !removing) onCancel?.();
      }}
    >
      <CourtPicture sportId={sportId} surface={draft.surface} />
      <div className={styles.fields}>
        <TextField
          name="name"
          label={messages.management.name}
          value={draft.name}
          maxLength={40}
          autoComplete="off"
          error={
            missing.includes("name")
              ? t.nameMissing
              : taken && taken === draft.name.trim()
                ? t.nameTaken
                : undefined
          }
          onChange={(event) => set({ name: event.target.value })}
        />
        <ListField
          label={t.sport}
          options={sportOptions}
          value={several ? "" : sportId}
          onChange={(event) => event.target.value && setDraft(withSport(draft, event.target.value))}
        />
        <ListField
          label={t.surface}
          options={surfaces.map((id) => ({ value: id, label: id ? t.surfaces[id] : t.notSaid }))}
          value={draft.surface ?? ""}
          onChange={(event) => set({ surface: (event.target.value || null) as Surface | null })}
        />
        <ListField
          label={t.roof}
          options={[
            ...(draft.indoor === null || draft.indoor === undefined ? [{ value: "", label: t.notSaid }] : []),
            { value: "no", label: t.open },
            { value: "yes", label: t.covered },
          ]}
          value={draft.indoor === null || draft.indoor === undefined ? "" : draft.indoor ? "yes" : "no"}
          onChange={(event) => set({ indoor: event.target.value ? event.target.value === "yes" : null })}
        />
        <ListField
          label={t.hours}
          options={[
            { value: "venue", label: format(t.venueHours, { hours: venueHours }) },
            { value: "own", label: t.ownHours },
          ]}
          value={draft.openingHours ? "own" : "venue"}
          onChange={(event) =>
            set({ openingHours: event.target.value === "own" ? { days: venue.openingHours.days } : null })
          }
        />
        <TextField
          name="price"
          label={t.price}
          value={draft.price}
          inputMode="numeric"
          autoComplete="off"
          error={missing.includes("price") ? t.priceMissing : undefined}
          onChange={(event) => set({ price: event.target.value })}
        />
      </div>
      {hourPrices && <p className={styles.quiet}>{t.hourPricesFirst}</p>}
      {draft.openingHours && (
        <HoursEditor days={draft.openingHours.days} onChange={(days) => set({ openingHours: { days } })} />
      )}
      <p role="alert" className={styles.problem}>
        {problem}
      </p>
      {inTheWay}
      <div className={styles.actions}>
        <Button type="submit" variant="primary" icon="check" aria-busy={busy || undefined}>
          {t.done}
        </Button>
        {onCancel && <Button onClick={onCancel}>{t.cancel}</Button>}
        {onMove && position && (
          <MoveButtons
            up={format(t.moveUp, { court: initial.name })}
            down={format(t.moveDown, { court: initial.name })}
            first={position.first}
            last={position.last}
            onMove={onMove}
          />
        )}
        {onRemove && (
          <Button variant="danger" className={styles.remove} onClick={() => setRemoving(true)}>
            {t.removeCourt}
          </Button>
        )}
      </div>
      {onRemove && (
        <ConfirmDialog
          open={removing}
          title={format(t.removeTitle, { court: initial.name })}
          body={t.removeBody}
          cancelLabel={messages.management.keep}
          confirmLabel={t.removeCourt}
          onCancel={() => setRemoving(false)}
          onConfirm={() => {
            setRemoving(false);
            void onRemove();
          }}
        />
      )}
    </form>
  );
}
