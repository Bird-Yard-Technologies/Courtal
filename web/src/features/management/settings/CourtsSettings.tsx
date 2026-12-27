"use client";

import { useEffect, useRef, useState, type SyntheticEvent } from "react";

import { ConfirmDialog } from "@/components/chrome/ConfirmDialog";
import { format } from "@/i18n";
import { useMessages } from "@/i18n/client";

import { Button, Icon, IconButton, ListField, Notice, TextField, type NoticeContent } from "../ui";
import { useChangeVenue, useVenue } from "../venue-context";
import { CourtPicture } from "./CourtPicture";
import {
  draftOf,
  firstCourt,
  hasHourPrices,
  inputOf,
  moved,
  nextName,
  surfacesFor,
  withSport,
  type Court,
  type CourtDraft,
  type Surface,
} from "./courts";
import { hoursText } from "./hours";
import { HoursEditor } from "./HoursEditor";
import { Outside, type BookingsOutside } from "./Outside";
import { addCourt, removeCourt, saveCourt, saveOrder } from "./save";
import styles from "./settings.module.css";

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
  const venue = useVenue();
  const change = useChangeVenue();
  const { courts } = venue;
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [outside, setOutside] = useState<BookingsOutside | null>(null);
  const [notice, setNotice] = useState<NoticeContent | null>(null);
  const notices = useRef(0);
  const list = useRef<HTMLUListElement>(null);
  const add = useRef<HTMLButtonElement>(null);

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
      add.current?.focus();
    } else if (outcome.status === "coming") setProblem(comingText(court, outcome.count));
    else setProblem(messages.management.actionFailed);
  }

  const comingText = (court: Court, n: number) =>
    n === 1 ? format(t.oneComing, { court: court.name }) : format(t.coming, { court: court.name, n });

  function added(court: Court) {
    setCourts((now) => [...now, court]);
    say(format(t.added, { court: court.name }), { label: t.undo, onUndo: () => void takeBack(court) });
  }

  async function addNext() {
    const last = courts[courts.length - 1];
    const { name: _, id: __, ...copy } = last;
    const outcome = await run(() =>
      addCourt({ ...copy, name: nextName(courts, (n) => format(t.courtName, { n })) }),
    );
    if (outcome?.status === "done") {
      added(outcome.value);
      setEditing(outcome.value.id);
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
            }}
          />
        </div>
        <Notice notice={notice} onClose={() => setNotice(null)} />
      </>
    );
  }

  return (
    <>
      <ul ref={list} className={styles.list}>
        {courts.map((court, index) =>
          editing === court.id ? (
            <li key={court.id}>
              <CourtForm
                initial={draftOf(court)}
                sports={sports}
                focus="name"
                busy={busy}
                problem={problem}
                hourPrices={hasHourPrices(venue, court.id)}
                position={{ first: index === 0, last: index === courts.length - 1 }}
                onMove={(by) => void reorder(index, by)}
                onCancel={() => {
                  setProblem("");
                  close(court);
                }}
                onSave={async (input) => {
                  const outcome = await run(() => saveCourt(court.id, input));
                  if (outcome?.status === "done") {
                    const { court: saved, outside: left } = outcome.value;
                    setCourts((now) => now.map((one) => (one.id === saved.id ? saved : one)));
                    setOutside(left.count > 0 ? left : null);
                    say(messages.management.changesSaved);
                    close(court);
                  } else if (outcome) setProblem(messages.management.actionFailed);
                }}
                onRemove={async () => {
                  const outcome = await run(() => removeCourt(court.id));
                  if (outcome?.status === "done" || outcome?.status === "changed") {
                    setEditing(null);
                    setCourts((now) => now.filter(({ id }) => id !== court.id));
                    say(format(t.removed, { court: court.name }));
                    add.current?.focus();
                  } else if (outcome?.status === "coming") setProblem(comingText(court, outcome.count));
                  else if (outcome) setProblem(messages.management.actionFailed);
                }}
              />
            </li>
          ) : (
            <CourtRow
              key={court.id}
              court={court}
              sports={sports}
              // One row at a time, so nothing that was typed is lost.
              disabled={editing !== null}
              onEdit={() => {
                setProblem("");
                setEditing(court.id);
              }}
            />
          ),
        )}
      </ul>
      <p role="alert" className={styles.problem}>
        {editing === null ? problem : ""}
      </p>
      <Button
        ref={add}
        variant="primary"
        size="large"
        icon="plus"
        disabled={editing !== null && notice === null}
        aria-busy={busy || undefined}
        onClick={() => void addNext()}
      >
        {t.addCourt}
      </Button>
      {outside && <Outside outside={outside} onClose={() => setOutside(null)} />}
      <Notice notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}

function CourtRow({
  court,
  sports,
  disabled,
  onEdit,
}: {
  court: Court;
  sports: SportOption[];
  disabled: boolean;
  onEdit: () => void;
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
        disabled={disabled}
        onClick={onEdit}
      />
    </li>
  );
}

/** A court's row while it is changed. Enter saves and Escape leaves it as it was. */
function CourtForm({
  initial,
  sports,
  focus,
  busy,
  problem,
  hourPrices,
  position,
  onMove,
  onSave,
  onCancel,
  onRemove,
}: {
  initial: CourtDraft;
  sports: SportOption[];
  /** Where typing starts. */
  focus: "name" | "price";
  busy: boolean;
  problem: string;
  /** The court has prices by hour, set for the whole venue. */
  hourPrices?: boolean;
  position?: { first: boolean; last: boolean };
  onMove?: (by: -1 | 1) => void;
  onSave: (input: Exclude<ReturnType<typeof inputOf>, { missing: unknown }>) => Promise<void>;
  /** Not for the very first court: there is nothing to go back to. */
  onCancel?: () => void;
  onRemove?: () => Promise<void>;
}) {
  const messages = useMessages();
  const t = messages.venueSettings;
  const venue = useVenue();
  const [draft, setDraft] = useState(initial);
  const [missing, setMissing] = useState<("name" | "price")[]>([]);
  const [removing, setRemoving] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const set = (next: Partial<CourtDraft>) => setDraft((now) => ({ ...now, ...next }));

  // The name is marked, so typing replaces it.
  useEffect(() => {
    const input = form.current?.querySelector<HTMLInputElement>(`input[name="${focus}"]`);
    input?.focus();
    if (focus === "name") input?.select();
  }, [focus]);

  function save(event: SyntheticEvent) {
    event.preventDefault();
    const input = inputOf(draft);
    if ("missing" in input) {
      setMissing(input.missing);
      form.current?.querySelector<HTMLInputElement>(`input[name="${input.missing[0]}"]`)?.focus();
      return;
    }
    setMissing([]);
    void onSave(input);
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
      onSubmit={save}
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
          error={missing.includes("name") ? t.nameMissing : undefined}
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
      <div className={styles.actions}>
        <Button type="submit" variant="primary" icon="check" aria-busy={busy || undefined}>
          {t.done}
        </Button>
        {onCancel && <Button onClick={onCancel}>{t.cancel}</Button>}
        {onMove && position && (
          <div className={styles.order}>
            <button
              type="button"
              aria-label={format(t.moveUp, { court: initial.name })}
              disabled={position.first}
              onClick={() => onMove(-1)}
            >
              <Icon name="up" />
            </button>
            <button
              type="button"
              aria-label={format(t.moveDown, { court: initial.name })}
              disabled={position.last}
              onClick={() => onMove(1)}
            >
              <Icon name="down" />
            </button>
          </div>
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
