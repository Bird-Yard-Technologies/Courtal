"use client";

import { useRef, useState, type SyntheticEvent } from "react";

import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { bucharestToday, dateWithYear, fullDate } from "@/lib/dates";

import { Button, IconButton, ListField, Notice, TextField, type NoticeContent } from "../ui";
import { useChangeVenue, useVenue } from "../venue-context";
import { closuresOf, type Closure } from "./hours";
import { HoursEditor } from "./HoursEditor";
import { Outside, type BookingsOutside } from "./Outside";
import { addClosedDay, removeClosedDay, saveHours, type ClosedDay } from "./save";
import styles from "./settings.module.css";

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
  const [failed, setFailed] = useState<"hours" | "day" | null>(null);
  const [outside, setOutside] = useState<BookingsOutside | null>(null);
  const [notice, setNotice] = useState<NoticeContent | null>(null);
  const notices = useRef(0);
  const changed = JSON.stringify(days) !== JSON.stringify(venue.openingHours.days);
  const own = venue.courts.filter(({ openingHours }) => openingHours);

  function say(message: string, undo?: NoticeContent["undo"]) {
    notices.current += 1;
    setNotice({ id: notices.current, message, undo });
  }

  async function save() {
    if (busy) return;
    setBusy(true);
    setFailed(null);
    const outcome = await saveHours({ days });
    setBusy(false);
    if (outcome.status !== "done") return setFailed("hours");
    const { openingHours, outside: left } = outcome.value;
    change((now) => ({ ...now, openingHours }));
    setDays(openingHours.days);
    setOutside(left.count > 0 ? left : null);
    say(messages.management.changesSaved);
  }

  async function close(day: { date: string; courtId?: string; reason?: string }): Promise<boolean> {
    setFailed(null);
    const outcome = await addClosedDay(day);
    if (outcome.status !== "done") {
      setFailed("day");
      return false;
    }
    const { closedDay, outside: left } = outcome.value;
    change((now) => ({
      ...now,
      closedDays: inOrder([...now.closedDays.filter(({ id }) => id !== closedDay.id), closedDay]),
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

  return (
    <>
      <HoursEditor days={days} onChange={setDays} />
      {own.length > 0 && (
        <p className={styles.quiet}>
          {format(t.ownHoursCourts, { courts: own.map(({ name }) => name).join(", ") })}
        </p>
      )}
      <p role="alert" className={styles.problem}>
        {failed === "hours" ? messages.management.actionFailed : ""}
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
        {venue.closedDays.length > 0 && <ClosedDays onOpen={(day) => void open(day)} />}
      </section>
      <Notice notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}

function ClosedDays({ onOpen }: { onOpen: (day: ClosedDay) => void }) {
  const venue = useVenue();
  return (
    <ul className={styles.list}>
      {closuresOf(venue.closedDays).map((closure) => (
        <ClosureRow key={closure.days[0].id} closure={closure} onOpen={onOpen} />
      ))}
    </ul>
  );
}

/** One closed day with its button, or several in a row that unfold to one row each. */
function ClosureRow({ closure, onOpen }: { closure: Closure; onOpen: (day: ClosedDay) => void }) {
  const t = useMessages().venueSettings;
  const language = useLanguage();
  const venue = useVenue();
  const [unfolded, setUnfolded] = useState(false);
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
    </li>
  );
}

function CloseDay({
  onClose,
}: {
  onClose: (day: { date: string; courtId?: string; reason?: string }) => Promise<boolean>;
}) {
  const messages = useMessages();
  const t = messages.venueSettings;
  const venue = useVenue();
  const [date, setDate] = useState("");
  const [courtId, setCourtId] = useState("");
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  async function submit(event: SyntheticEvent) {
    event.preventDefault();
    if (busy) return;
    // The browser's own field also takes a day that has passed, when it is typed.
    if (!date || date < bucharestToday()) {
      setProblem(date ? t.datePassed : t.dateMissing);
      form.current?.querySelector<HTMLInputElement>('input[type="date"]')?.focus();
      return;
    }
    setProblem("");
    setBusy(true);
    const done = await onClose({
      date,
      courtId: courtId || undefined,
      reason: reason.trim() || undefined,
    });
    setBusy(false);
    // The court and the reason stay, for a holiday of several days.
    if (done) setDate("");
  }

  return (
    <form ref={form} noValidate className={styles.closeDay} onSubmit={(event) => void submit(event)}>
      <TextField
        type="date"
        label={messages.management.date}
        value={date}
        min={bucharestToday()}
        error={problem || undefined}
        onChange={(event) => setDate(event.target.value)}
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
        {t.closeDay}
      </Button>
    </form>
  );
}
