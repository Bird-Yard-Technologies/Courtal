"use client";

import { useRef, useState, type SyntheticEvent } from "react";

import { ConfirmDialog } from "@/components/chrome/ConfirmDialog";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { addDays, bucharestToday, dateWithYear, fullDate } from "@/lib/dates";

import { closing, Button, IconButton, ListField, Notice, TextField, type NoticeContent } from "../ui";
import { loadVenue } from "../venue";
import { useChangeVenue, useVenue } from "../venue-context";
import { closuresOf, hoursFit, mergedDays, type Closure } from "./hours";
import { HoursEditor } from "./HoursEditor";
import { Outside, type BookingsOutside } from "./Outside";
import { addClosedDay, removeClosedDay, reopenDays, saveHours, type ClosedDay } from "./save";
import styles from "./settings.module.css";

/** The longest closure the backend takes. */
const YEAR = 365;

type ToClose = Parameters<typeof addClosedDay>[0];

/** Soonest first, and the whole venue before one court. */
const inOrder = (days: ClosedDay[]) =>
  [...days].sort((a, b) => a.date.localeCompare(b.date) || (a.courtId ?? "").localeCompare(b.courtId ?? ""));

/** The venue's opening hours and the days it is closed (COURTAL-242). Neither ever removes a booking. */
export function HoursSettings() {
  const messages = useMessages();
  const t = messages.venueSettings;
  const venue = useVenue();
  const change = useChangeVenue();
  const [days, setDays] = useState(venue.openingHours.days);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<"hours" | "newer" | "day" | null>(null);
  const [outside, setOutside] = useState<BookingsOutside | null>(null);
  const [notice, setNotice] = useState<NoticeContent | null>(null);
  const notices = useRef(0);
  const hours = useRef<HTMLDivElement>(null);
  const changed = JSON.stringify(days) !== JSON.stringify(venue.openingHours.days);
  const own = venue.courts.filter(({ openingHours }) => openingHours);

  function say(message: string, undo?: NoticeContent["undo"]) {
    notices.current += 1;
    setNotice({ id: notices.current, message, undo });
  }

  async function save() {
    if (busy) return;
    if (!hoursFit(days)) {
      // The hours already say what is wrong.
      hours.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    setBusy(true);
    setFailed(null);
    const { version } = venue.openingHours;
    const outcome = await saveHours({ days, version });
    const newer = outcome.status === "changed" ? await loadVenue() : null;
    setBusy(false);
    if (newer?.status === "ready") {
      const { openingHours } = newer.venue;
      setDays(mergedDays(venue.openingHours.days, days, openingHours.days));
      change((now) => ({ ...now, openingHours }));
      return setFailed("newer");
    }
    if (outcome.status !== "done") return setFailed("hours");
    const { openingHours, outside: left } = outcome.value;
    change((now) => ({ ...now, openingHours }));
    setDays(openingHours.days);
    setOutside(left.count > 0 ? left : null);
    say(messages.management.changesSaved);
  }

  async function close(day: ToClose): Promise<boolean> {
    setFailed(null);
    const outcome = await addClosedDay(day);
    if (outcome.status !== "done") {
      setFailed("day");
      return false;
    }
    const { closedDays, outside: left } = outcome.value;
    const ids = new Set(closedDays.map(({ id }) => id));
    change((now) => ({
      ...now,
      closedDays: inOrder([...now.closedDays.filter(({ id }) => !ids.has(id)), ...closedDays]),
    }));
    setOutside(left.count > 0 ? left : null);
    return true;
  }

  async function open(day: ClosedDay) {
    setFailed(null);
    const outcome = await removeClosedDay(day.id);
    // Someone else may have opened it already.
    if (outcome.status !== "done" && outcome.status !== "changed") return setFailed("day");
    change((now) => ({ ...now, closedDays: now.closedDays.filter(({ id }) => id !== day.id) }));
    say(t.dayOpened, {
      label: t.undo,
      onUndo: () =>
        void close({
          date: day.date,
          courtId: day.courtId ?? undefined,
          reason: day.reason ?? undefined,
        }),
    });
  }

  async function openAll(closed: ClosedDay[]) {
    setFailed(null);
    const ids = closed.map(({ id }) => id);
    const outcome = await reopenDays(ids);
    if (outcome.status !== "done") return setFailed("day");
    change((now) => ({ ...now, closedDays: now.closedDays.filter(({ id }) => !ids.includes(id)) }));
    say(t.daysOpened);
  }

  return (
    <>
      <div ref={hours}>
        <HoursEditor days={days} onChange={setDays} />
      </div>
      {own.length > 0 && (
        <p className={styles.quiet}>
          {format(t.ownHoursCourts, { courts: own.map(({ name }) => name).join(", ") })}
        </p>
      )}
      <p role="alert" className={styles.problem}>
        {failed === "newer"
          ? messages.management.savedMeanwhile
          : failed === "hours"
            ? messages.management.actionFailed
            : ""}
      </p>
      <Button
        variant="primary"
        size="large"
        className={styles.save}
        disabled={!changed}
        aria-busy={busy || undefined}
        onClick={() => void save()}
      >
        {messages.management.save}
      </Button>
      {outside && <Outside outside={outside} onClose={() => setOutside(null)} />}

      <section className={styles.part2}>
        <h2>{t.closedDays}</h2>
        <p className={styles.quiet}>{t.closedDaysText}</p>
        <CloseDay onClose={close} />
        <p role="alert" className={styles.problem}>
          {failed === "day" ? messages.management.actionFailed : ""}
        </p>
        {venue.closedDays.length > 0 && (
          <ClosedDays onOpen={(day) => void open(day)} onOpenAll={(all) => void openAll(all)} />
        )}
      </section>
      <Notice notice={notice} onClose={(id) => setNotice(closing(id))} />
    </>
  );
}

type Opening = { onOpen: (day: ClosedDay) => void; onOpenAll: (days: ClosedDay[]) => void };

function ClosedDays(opening: Opening) {
  const venue = useVenue();
  return (
    <ul className={styles.list}>
      {closuresOf(venue.closedDays).map((closure) => (
        <ClosureRow key={closure.days[0].id} closure={closure} {...opening} />
      ))}
    </ul>
  );
}

/** One closed day with its button, or several in a row that open together or unfold to one row each. */
function ClosureRow({ closure, onOpen, onOpenAll }: { closure: Closure } & Opening) {
  const t = useMessages().venueSettings;
  const language = useLanguage();
  const venue = useVenue();
  const [unfolded, setUnfolded] = useState(false);
  const [asking, setAsking] = useState(false);
  const { from, to, courtIds, days } = closure;
  const nameOf = (courtId: string | null) =>
    courtId ? venue.courts.find(({ id }) => id === courtId)?.name : t.wholeVenue;
  // In the venue's order, not that of their ids.
  const names = [null, ...venue.courts.map(({ id }) => id)].filter((id) => courtIds.includes(id)).map(nameOf);
  const about = [...names, days[0].reason].filter(Boolean).join(", ");
  if (days.length === 1) {
    const date = fullDate(from, language);
    return (
      <li className={styles.closedDay}>
        <div>
          <h3>{date}</h3>
          <span>{about}</span>
        </div>
        <IconButton icon="close" label={format(t.openDay, { day: date })} onClick={() => onOpen(days[0])} />
      </li>
    );
  }
  const title =
    from === to
      ? fullDate(from, language)
      : format(t.closedFromTo, { from: dateWithYear(from, language), to: dateWithYear(to, language) });
  return (
    <li>
      <details className={styles.closure} onToggle={(event) => setUnfolded(event.currentTarget.open)}>
        <summary>
          <h3>{title}</h3>
          <span>{about}</span>
        </summary>
        {unfolded && (
          <Button className={styles.openAll} onClick={() => setAsking(true)}>
            {t.openAll}
          </Button>
        )}
        {unfolded && (
          <ul>
            {days.map((day) => {
              const date = [fullDate(day.date, language), courtIds.length > 1 && nameOf(day.courtId)]
                .filter(Boolean)
                .join(", ");
              return (
                <li key={day.id} className={styles.closedDay}>
                  <span>{date}</span>
                  <IconButton
                    icon="close"
                    label={format(t.openDay, { day: date })}
                    onClick={() => onOpen(day)}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </details>
      {unfolded && (
        <ConfirmDialog
          open={asking}
          title={t.openAllTitle}
          body={`${title}. ${about}`}
          cancelLabel={t.keepClosed}
          confirmLabel={t.openAll}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            onOpenAll(days);
          }}
        />
      )}
    </li>
  );
}

function CloseDay({ onClose }: { onClose: (day: ToClose) => Promise<boolean> }) {
  const messages = useMessages();
  const t = messages.venueSettings;
  const venue = useVenue();
  const [date, setDate] = useState("");
  /** The last day, when there are several. */
  const [until, setUntil] = useState("");
  const [courtId, setCourtId] = useState("");
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<{ at: "date" | "until"; text: string }>();
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  async function submit(event: SyntheticEvent) {
    event.preventDefault();
    if (busy) return;
    // The browser's own field also takes a day that has passed, when it is typed.
    const wrong =
      !date || date < bucharestToday()
        ? { at: "date" as const, text: date ? t.datePassed : t.dateMissing }
        : until && (until < date || until > addDays(date, YEAR))
          ? { at: "until" as const, text: until < date ? t.untilBefore : t.untilFar }
          : undefined;
    setProblem(wrong);
    if (wrong) {
      form.current?.querySelector<HTMLInputElement>(`input[name="${wrong.at}"]`)?.focus();
      return;
    }
    setBusy(true);
    const done = await onClose({
      date,
      until: until || undefined,
      courtId: courtId || undefined,
      reason: reason.trim() || undefined,
    });
    setBusy(false);
    if (!done) return;
    // The court and the reason stay, for the next closure.
    setDate("");
    setUntil("");
  }

  return (
    <form ref={form} noValidate className={styles.closeDay} onSubmit={(event) => void submit(event)}>
      <TextField
        type="date"
        name="date"
        label={messages.management.date}
        value={date}
        min={bucharestToday()}
        error={problem?.at === "date" ? problem.text : undefined}
        onChange={(event) => setDate(event.target.value)}
      />
      <TextField
        type="date"
        name="until"
        label={t.closeUntil}
        value={until}
        min={date || bucharestToday()}
        error={problem?.at === "until" ? problem.text : undefined}
        onChange={(event) => setUntil(event.target.value)}
      />
      <ListField
        label={t.whatCloses}
        options={[
          { value: "", label: t.wholeVenue },
          ...venue.courts.map(({ id, name }) => ({ value: id, label: name })),
        ]}
        value={courtId}
        onChange={(event) => setCourtId(event.target.value)}
      />
      <TextField
        label={messages.management.reason}
        placeholder={messages.management.optional}
        value={reason}
        maxLength={80}
        autoComplete="off"
        onChange={(event) => setReason(event.target.value)}
      />
      <Button type="submit" aria-busy={busy || undefined}>
        {until && until !== date ? t.closeDays : t.closeDay}
      </Button>
    </form>
  );
}
