"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { addDays, bucharestDate, bucharestTime, bucharestToday, spokenDate } from "@/lib/dates";

import { closing, Button, ChoiceRow, Icon, IconButton, ListField, Notice, type NoticeContent } from "../ui";
import { dayText } from "../members/members";
import { useVenue } from "../venue-context";
import { BookingPanel, type Chosen, type PanelFor, type PanelHandle } from "./BookingPanel";
import { BookingSearch } from "./BookingSearch";
import styles from "./calendar.module.css";
import { CancelledBookings } from "./CancelledBookings";
import { withoutBlock } from "./blocks";
import { BlockCard, BookingCard } from "./cards";
import {
  dateFrom,
  dayTitle,
  emptySchedule,
  leavesHole,
  nextFree,
  openOn,
  weekdayAndDay,
  weekOf,
  weekTitle,
  sentences,
  toldBy,
  toReturn,
  type CourtBlock,
  type CourtBooking,
  type PlayerChange,
  type Schedule,
} from "./day";
import { DayTotal } from "./DayTotal";
import { forgetKept, readKept, writeKept, type Kept } from "./kept";
import { PlayerNews } from "./PlayerNews";
import { PlayersToCall } from "./PlayersToCall";
import { loadDays, useSchedule } from "./schedule";
import { TimeGrid, type Column, type Opened } from "./TimeGrid";
import { usePhone } from "./use-phone";

/** How often the line for the current time moves. */
const TICK_MS = 15_000;
/** More courts than this, or longer names, go in a list in the week's bar. */
const IN_A_ROW = 4;

type View = "day" | "week";

/** The time now, kept up to date. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** Says once that what a card was open for is not in the calendar any more. */
function Gone({ onGone }: { onGone: () => void }) {
  const say = useRef(onGone);
  useEffect(() => say.current(), []);
  return null;
}

/**
 * The calendar: the day with every court (designs 1 to 7), or the week of one court (design 8).
 *
 * The address keeps what is shown, so a reload keeps it: /?date=2026-12-18&view=week&court=<id>. Each part
 * is left out when it is the usual one: today, the day, the first court. Without a date it is today, also
 * after midnight on a screen that is never closed. The court stays in the address in the day as well, so
 * going back to the week shows the same court.
 *
 * A phone has room for one court, so its day has the choice of a court too (COURTAL-245).
 */
export function CalendarView() {
  const t = useMessages().management;
  const language = useLanguage();
  const venue = useVenue();
  const now = useNow();
  const today = bucharestToday(now);
  const params = useSearchParams();
  const date = dateFrom(params.get("date")) ?? today;
  const view: View = params.get("view") === "week" ? "week" : "day";
  const court = venue.courts.find(({ id }) => id === params.get("court")) ?? venue.courts[0];
  const dates = view === "week" ? weekOf(date) : [date];
  const phone = usePhone();
  /** One court is shown, and which one can be chosen. */
  const oneCourt = view === "week" || phone;
  const { schedule, failed, reload, change } = useSchedule(dates[0], dates[dates.length - 1]);

  /** `unsaved`: what was pressed on it was not saved, because someone else had changed the booking. */
  const [card, setCard] = useState<(Opened & { anchor: HTMLElement; unsaved?: boolean }) | null>(null);
  const [panel, setPanel] = useState<(PanelFor & { key: number }) | null>(null);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  /** A new booking that was left half-typed (COURTAL-411), and the one in the panel as it is typed. */
  const [kept, setKept] = useState(() => readKept(venue.id));
  const typed = useRef<Kept | null>(null);
  /** The booking or block that was just saved, until it is in view. */
  const [saved, setSaved] = useState<string | null>(null);
  const [notice, setNotice] = useState<NoticeContent | null>(null);
  /** The next free hour is being looked for on days that are not shown. */
  const [finding, setFinding] = useState(false);
  const adding = useRef(0);
  /** A booking the search found, until its day is here and its card opens. */
  const [found, setFound] = useState<CourtBooking | null>(null);
  /** A cancelled booking the search found. */
  const [foundCancelled, setFoundCancelled] = useState<string>();
  const calendar = useRef<HTMLDivElement>(null);
  const booker = useRef<PanelHandle>(null);
  const notices = useRef(0);
  const title = useRef<HTMLHeadingElement>(null);

  function go(next: { date?: string; view?: View; court?: string }) {
    setCard(null);
    setFound(null);
    setFoundCancelled(undefined);
    setSaved(null);
    const shown = { date, view, court: court.id, ...next };
    const query = new URLSearchParams();
    if (shown.date !== today) query.set("date", shown.date);
    if (shown.view === "week") query.set("view", "week");
    if (shown.court !== venue.courts[0].id) query.set("court", shown.court);
    // Not a new step in the history: Back leaves the calendar instead of walking through the days.
    const search = query.toString();
    window.history.replaceState(null, "", search ? `?${search}` : window.location.pathname);
  }

  /**
   * Changes what the calendar shows after a change was saved, and says so. The card or the panel it was
   * made in closes, and the keyboard goes to the title. Without `edit`, it only says what happened: that something
   * is not there any more.
   */
  function show(message: string, edit?: (schedule: Schedule) => Schedule) {
    setCard(null);
    closePanel();
    if (edit) change(edit);
    notices.current += 1;
    setNotice({ id: notices.current, message, bad: !edit });
    title.current?.focus();
  }

  /** Opens the day of a booking the search found; its card follows once the day is on screen. */
  function openFound(booking: CourtBooking) {
    closePanel();
    const day = bucharestDate(booking.startsAt);
    go(oneCourt ? { date: day, court: booking.courtId } : { date: day });
    // One that was cancelled is in the list of those, not on a court.
    if (booking.status === "cancelled") setFoundCancelled(booking.id);
    else setFound(booking);
    // What is shown may be up to half a minute old.
    if (dates.includes(day) && (!oneCourt || booking.courtId === court.id)) void reload();
  }
  useEffect(() => {
    if (!found || !schedule || bucharestDate(found.startsAt) !== date) return;
    const tile = calendar.current?.querySelector<HTMLElement>(`[data-item="${CSS.escape(found.id)}"]`);
    if (!tile) return;
    tile.scrollIntoView({ block: "center", inline: "center" });
    setFound(null);
    setCard({ kind: "booking", id: found.id, anchor: tile });
    // With one court shown it can change as well, and its tiles come after it.
  }, [found, schedule, date, court.id]);

  // The panel makes the calendar narrower: the place being chosen stays in view beside it (COURTAL-432).
  useEffect(() => {
    if (!chosen || phone) return;
    calendar.current
      ?.querySelector<HTMLElement>("[data-chosen]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [chosen, phone]);

  // What was just saved can be outside the hours in view, such as a booking at 23:30 (COURTAL-380).
  useEffect(() => {
    if (!saved) return;
    const tile = calendar.current?.querySelector<HTMLElement>(`[data-item="${CSS.escape(saved)}"]`);
    if (!tile) return;
    tile.scrollIntoView({ block: "nearest", inline: "nearest" });
    setSaved(null);
  }, [saved, schedule]);

  const put = <T extends { id: string }>(list: T[], item: T) => [
    ...list.filter(({ id }) => id !== item.id),
    item,
  ];
  const without = <T extends { id: string }>(list: T[], item: T) => list.filter(({ id }) => id !== item.id);

  function openPanel(open: PanelFor) {
    keepTyped();
    setCard(null);
    setPanel({ ...open, key: (panel?.key ?? 0) + 1 });
  }

  function keepTyped() {
    if (typed.current) setKept(typed.current);
    typed.current = null;
  }

  /** The kept booking, on its own day. A day that has passed is today. */
  function goOn({ draft }: Kept) {
    const day = draft.date < today ? today : draft.date;
    const { courtId, from, length } = draft;
    openPanel({
      mode: "new",
      courtId,
      date: day,
      from,
      length,
      kept: { ...kept!, draft: { ...draft, date: day } },
    });
    setKept(null);
  }

  function closePanel() {
    keepTyped();
    setPanel(null);
    setChosen(null);
  }

  /**
   * "Rezervare": the next time a booking fits, from now on, on the day shown or one after it. In the week,
   * on the court shown.
   */
  async function addNext() {
    adding.current += 1;
    const mine = adding.current;
    const { slotStepMinutes: step, lengthsMinutes } = venue.bookingRules;
    const length = Math.min(...lengthsMinutes);
    const courtIds = view === "week" ? [court.id] : undefined;
    const start = date < today ? today : date;
    const [hour, minute] = bucharestTime(now.toISOString()).split(":").map(Number);
    const after = start === today ? hour * 60 + minute : 0;
    const known = (day: string) => (schedule && dates.includes(day) ? schedule : emptySchedule(venue, [day]));
    // The first day with room, within two weeks. Days that are not shown are asked for a week at a time (COURTAL-391);
    // when they cannot be, the panel says when the time is taken, once it knows.
    let ahead: { last: string; schedule: Schedule } | undefined;
    for (let i = 0; i < 14; i += 1) {
      const day = addDays(start, i);
      if (!(schedule && dates.includes(day)) && !(ahead && day <= ahead.last)) {
        const last = addDays(day, 6);
        setFinding(true);
        const loaded = await loadDays(day, last);
        setFinding(false);
        // They went on to something else meanwhile.
        if (mine !== adding.current) return;
        ahead = {
          last,
          schedule:
            loaded ??
            emptySchedule(
              venue,
              [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(day, n)),
            ),
        };
      }
      const on = schedule && dates.includes(day) ? schedule : ahead!.schedule;
      const free = nextFree(on, day, { after: i === 0 ? after : 0, step, length, courtIds });
      if (free) {
        // Another day than the one on the screen is easy to miss (COURTAL-330).
        const shown = known(date);
        const closed = shown.courts
          .filter(({ id, active }) => active && (!courtIds || courtIds.includes(id)))
          .every(({ id }) => openOn(shown, id, date).length === 0);
        const why = date < today ? "past" : closed ? "closed" : "full";
        const instead = day === date ? undefined : ({ day: date, why } as const);
        return openPanel({ mode: "new", date: day, length, courtId: free.courtId, from: free.from, instead });
      }
    }
    openPanel({ mode: "new", date: start, length, courtId: courtIds?.[0] ?? court.id, from: 9 * 60 });
  }

  function edit(item: { booking: CourtBooking } | { block: CourtBlock }) {
    openPanel("booking" in item ? { mode: "booking", ...item } : { mode: "block", ...item });
  }

  // The columns: every court on the day, or every day of one court's week.
  const columns: Column[] =
    view === "day"
      ? (phone ? [court] : venue.courts).map(({ id, name }) => ({
          courtId: id,
          date,
          head: <h2>{name}</h2>,
          label: name,
          open: Boolean(schedule) && date >= today,
        }))
      : dates.map((day) => {
          const [weekday, number] = weekdayAndDay(day, language);
          return {
            courtId: court.id,
            date: day,
            head: (
              <h2
                className={styles.weekday}
                aria-label={spokenDate(day, language)}
                aria-current={day === today ? "date" : undefined}
              >
                {weekday} <b>{number}</b>
              </h2>
            ),
            label: spokenDate(day, language),
            open: Boolean(schedule) && day >= today,
          };
        });

  const courts = venue.courts.map(({ id, name }) => ({ value: id, label: name }));
  const inARow = courts.length <= IN_A_ROW && courts.every(({ label }) => label.length <= 10);
  const step = view === "week" ? 7 : 1;
  const isShown = ({ courtId }: CourtBooking) => columns.some((column) => column.courtId === courtId);
  // A phone's day shows one court, and the day's total counts all of them: money to give back on another court is
  // said here too (COURTAL-362).
  const otherCourts = phone && view === "day";
  const cancelled = (schedule?.cancelled ?? []).filter(
    (one) => isShown(one) || (otherCourts && toReturn(one) > 0),
  );
  const backElsewhere = otherCourts
    ? (schedule?.bookings ?? []).filter((one) => !isShown(one) && toReturn(one) > 0)
    : [];
  // What was taken on this day, also for bookings on other days (COURTAL-409).
  const taken =
    date <= today && schedule?.taken
      ? (schedule.taken.find(({ day }) => day === date) ?? { cashRon: 0, cardRon: 0, otherRon: 0 })
      : undefined;
  const tookSome = taken && (taken.cashRon !== 0 || taken.cardRon !== 0 || taken.otherRon !== 0);
  const booking = card?.kind === "booking" && schedule?.bookings.find(({ id }) => id === card.id);
  const block = card?.kind === "block" && schedule?.blocks.find(({ id }) => id === card.id);
  const cardProps = card && {
    anchor: card.anchor,
    onClose: () => setCard(null),
    onStale: () => {
      setCard((now) => now && { ...now, unsaved: true });
      void reload();
    },
  };

  return (
    <>
      <div
        ref={calendar}
        className={styles.calendar}
        data-panel={Boolean(panel) || undefined}
        data-notice={Boolean(notice) || undefined}
      >
        <div className={styles.bar} data-view={view}>
          <IconButton
            icon="left"
            label={view === "week" ? t.previousWeek : t.previousDay}
            onClick={() => go({ date: addDays(date, -step) })}
          />
          <IconButton
            icon="right"
            label={view === "week" ? t.nextWeek : t.nextDay}
            onClick={() => go({ date: addDays(date, step) })}
          />
          <h1 ref={title} tabIndex={-1} aria-live="polite">
            {view === "week" ? weekTitle(dates, language) : dayTitle(date, language)}
          </h1>
          <Button className={styles.today} onClick={() => go({ date: today })}>
            {t.today}
          </Button>
          {/* The browser's own calendar, for any day. */}
          <label className={styles.jump}>
            <Icon name="calendar" />
            <input
              type="date"
              aria-label={t.jump}
              value={date}
              onClick={(event) => event.currentTarget.showPicker?.()}
              onChange={(event) => {
                const day = dateFrom(event.target.value);
                if (day) go({ date: day });
              }}
            />
          </label>
          <ChoiceRow
            label={t.view}
            hideLabel
            options={[
              { value: "day", label: t.day },
              { value: "week", label: t.week },
            ]}
            value={view}
            onChange={(next) => go({ view: next })}
          />
          {oneCourt && (
            <>
              {inARow && (
                <div className={styles.courtRow}>
                  <ChoiceRow
                    label={t.court}
                    hideLabel
                    options={courts}
                    value={court.id}
                    onChange={(next) => go({ court: next })}
                  />
                </div>
              )}
              {/* In place of the row where there is no room for it (calendar.module.css). */}
              <div className={styles.courtList} data-instead={inARow || undefined}>
                <ListField
                  label={t.court}
                  hideLabel
                  options={courts}
                  value={court.id}
                  onChange={(event) => go({ court: event.target.value })}
                />
              </div>
            </>
          )}
          <BookingSearch short={Boolean(panel)} onPick={openFound} />
          <Button
            variant="primary"
            icon="plus"
            className={styles.add}
            aria-haspopup="dialog"
            onClick={() => void addNext()}
            aria-busy={finding || undefined}
          >
            <span>{t.booking}</span>
          </Button>
          {failed && schedule && (
            <div role="alert" className={styles.failed}>
              {t.notUpdated}
              <Button onClick={() => void reload()}>{t.tryAgain}</Button>
            </div>
          )}
        </div>
        {kept && !panel && (
          <div className={styles.kept}>
            <span>
              {t.keptBooking} <b>{kept.draft.name.trim() || kept.draft.phone.trim() || t.noName}</b>
            </span>
            <Button variant="primary" onClick={() => goOn(kept)}>
              {t.keepEditing}
            </Button>
            <Button
              onClick={() => {
                setKept(null);
                forgetKept();
                title.current?.focus();
              }}
            >
              {t.discard}
            </Button>
          </div>
        )}
        <PlayerNews
          news={schedule?.playerChanges ?? []}
          onSeen={(seen) => {
            const same = (a: PlayerChange, b: PlayerChange) => a.booking.id === b.booking.id && a.at === b.at;
            change((day) => ({
              ...day,
              playerChanges: day.playerChanges.filter((one) => !seen.some((other) => same(one, other))),
            }));
            title.current?.focus();
          }}
          onShow={openFound}
        />
        {schedule && schedule.playersToCall.length > 0 && (
          <PlayersToCall
            players={schedule.playersToCall}
            onCalled={({ bookingId }) => {
              change((day) => ({
                ...day,
                playersToCall: day.playersToCall.filter((one) => one.bookingId !== bookingId),
              }));
              title.current?.focus();
            }}
          />
        )}
        {schedule && cancelled.length > 0 && (
          <CancelledBookings
            key={`${dates[0]} ${view} ${foundCancelled ?? ""}`}
            show={foundCancelled}
            bookings={cancelled}
            schedule={schedule}
            today={today}
            week={view === "week"}
            onRestored={(back, taken) => {
              const said =
                back[0].source !== "manual"
                  ? t.restoredPlayer
                  : back.length > 1
                    ? format(t.restoredAll, { n: back.length })
                    : t.restored;
              const left = taken.map((day) => dayText(day, language)).join(", ");
              show(
                left ? `${said.replace(/\.$/, "")}. ${format(t.restoredTaken, { days: left })}` : said,
                (day) => ({
                  ...day,
                  bookings: back.reduce(put, day.bookings),
                  cancelled: back.reduce(without, day.cancelled),
                }),
              );
            }}
            onChanged={(booking) => {
              change((day) => ({
                ...day,
                cancelled: day.cancelled.map((one) => (one.id === booking.id ? booking : one)),
              }));
              void reload();
            }}
            onStale={() => void reload()}
          />
        )}
        {schedule &&
          view === "day" &&
          (tookSome || schedule.bookings.length + schedule.cancelled.length > 0) && (
            <DayTotal
              bookings={[...schedule.bookings, ...schedule.cancelled].filter(
                ({ startsAt }) => bucharestDate(startsAt) === date,
              )}
              elsewhere={backElsewhere}
              taken={taken}
              isToday={date === today}
              onShow={openFound}
            />
          )}
        {failed && !schedule ? (
          // Never an empty grid: that would look like a free day (COURTAL-327).
          <div role="alert" className={styles.noDay}>
            <p>{t.notLoaded}</p>
            <Button onClick={() => void reload()}>{t.tryAgain}</Button>
          </div>
        ) : (
          <TimeGrid
            // A new day or week starts scrolled to the time now, without the last one's spot under the mouse.
            key={`${view} ${dates[0]} ${view === "week" ? court.id : ""}`}
            columns={columns}
            now={now}
            label={
              view === "week" ? `${court.name}, ${weekTitle(dates, language)}` : spokenDate(date, language)
            }
            narrow={view === "week"}
            small={phone && view === "week"}
            schedule={schedule ?? emptySchedule(venue, dates)}
            busy={!schedule}
            spot={{
              // Staff are not held to the hours players can start at (COURTAL-378).
              step: 30,
              length: Math.min(...venue.bookingRules.lengthsMinutes),
            }}
            opened={
              card ??
              (panel?.mode === "booking"
                ? { kind: "booking", id: panel.booking.id }
                : panel?.mode === "block"
                  ? { kind: "block", id: panel.block.id }
                  : null)
            }
            chosen={chosen ?? undefined}
            onOpen={(item, anchor) => {
              // On a phone the card is at the bottom, where the notice would cover its buttons.
              if (phone) setNotice(null);
              setCard({ ...item, anchor });
            }}
            onSpot={(spot) => {
              if (booker.current?.take(spot)) return;
              const { courtId, date: day, from, to } = spot;
              openPanel({ mode: "new", courtId, date: day, from, length: to - from });
            }}
          />
        )}
      </div>
      {panel && (
        <BookingPanel
          key={panel.key}
          ref={booker}
          open={panel}
          latest={
            panel.mode === "booking"
              ? schedule?.bookings.find(({ id }) => id === panel.booking.id)
              : panel.mode === "block"
                ? schedule?.blocks.find(({ id }) => id === panel.block.id)
                : undefined
          }
          schedule={schedule && { dates, day: schedule }}
          today={today}
          now={now}
          onChoose={(next) => {
            setChosen(next);
            // The calendar follows what is chosen: its day, and its court too when only one is shown.
            const moved = !dates.includes(next.date) ? { date: next.date } : {};
            const switched = oneCourt && next.courtId !== court.id ? { court: next.courtId } : {};
            if ("date" in moved || "court" in switched) go({ ...moved, ...switched });
          }}
          keeps={kept === null}
          onTyped={(next) => {
            typed.current = next;
            if (next) writeKept(venue.id, next);
            else if (!kept) forgetKept();
          }}
          onSaved={(done, message) => {
            if (typed.current) forgetKept();
            typed.current = null;
            show(message, (day) =>
              "bookings" in done
                ? { ...day, bookings: done.bookings.reduce(put, day.bookings) }
                : { ...day, blocks: done.blocks.reduce(put, day.blocks) },
            );
            setSaved(("bookings" in done ? done.bookings : done.blocks)[0]?.id ?? null);
            if ("bookings" in done) void reload();
          }}
          onRemoved={(removed, message) =>
            show(message, (day) =>
              "booking" in removed
                ? {
                    ...day,
                    bookings: without(day.bookings, removed.booking),
                    cancelled: put(day.cancelled, removed.booking),
                  }
                : { ...day, blocks: withoutBlock(day.blocks, removed.block) },
            )
          }
          onStale={() => void reload()}
          onGone={(message) => show(message)}
          onClose={closePanel}
        />
      )}
      {/* A colleague cancelled, moved or removed it meanwhile: its card closes, but not without a word (COURTAL-350). */}
      {card && schedule && !booking && !block && (
        <Gone
          key={card.id}
          onGone={() => {
            const gone = card.kind === "block" ? t.blockGone : t.bookingGone;
            show(card.unsaved ? `${gone} ${t.nothingSaved}` : gone);
          }}
        />
      )}
      {booking && cardProps && (
        <BookingCard
          key={booking.id}
          {...cardProps}
          booking={booking}
          now={now}
          onEdit={() => edit({ booking })}
          onChanged={(next) => {
            change((day) => ({
              ...day,
              bookings: day.bookings.map((one) => (one.id === next.id ? next : one)),
            }));
            // What was taken today is added up by the server.
            void reload();
          }}
          onCancelled={(cancelled, following) =>
            show(
              sentences(
                toldBy(following ? t.cancelledFollowing : t.cancelled, cancelled, t.callThem),
                ...(leavesHole(cancelled, schedule?.blocks ?? []) ? [t.holeLeft] : []),
              ),
              (day) => ({
                ...day,
                bookings: without(day.bookings, cancelled),
                cancelled: put(day.cancelled, cancelled),
              }),
            )
          }
        />
      )}
      {block && cardProps && (
        <BlockCard
          key={block.id}
          {...cardProps}
          block={block}
          onEdit={() => edit({ block })}
          onRemoved={(following) =>
            show(t.unblocked, (day) => ({
              ...day,
              blocks: withoutBlock(day.blocks, block, following),
            }))
          }
        />
      )}
      <Notice notice={notice} onClose={(id) => setNotice(closing(id))} />
    </>
  );
}
