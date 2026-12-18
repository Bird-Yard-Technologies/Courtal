"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useLanguage, useMessages } from "@/i18n/client";
import { addDays, bucharestDate, bucharestTime, bucharestToday, spokenDate } from "@/lib/dates";

import { Button, IconButton, Notice, type NoticeContent } from "../ui";
import { useVenue } from "../venue-context";
import styles from "./calendar.module.css";
import { BookingPanel, type Chosen, type PanelFor } from "./BookingPanel";
import { BookingSearch } from "./BookingSearch";
import { BlockCard, BookingCard } from "./cards";
import {
  dateFrom,
  dayTitle,
  emptyDay,
  nextFree,
  type CourtBlock,
  type CourtBooking,
  type Schedule,
} from "./day";
import { DayGrid, type Opened } from "./DayGrid";
import { useDay } from "./schedule";

/** How often the line for the current time moves. */
const TICK_MS = 15_000;

/** The time now, kept up to date. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/**
 * The calendar's day (designs 1, 3, 4 and 5). The day is in the address, /?date=2026-12-18, so a reload
 * keeps it. Without one it is today, also after midnight on a screen that is never closed.
 */
export function DayView() {
  const t = useMessages().management;
  const language = useLanguage();
  const venue = useVenue();
  const now = useNow();
  const today = bucharestToday(now);
  const date = dateFrom(useSearchParams().get("date")) ?? today;
  const { schedule, failed, reload, change } = useDay(date);

  const [card, setCard] = useState<(Opened & { anchor: HTMLElement }) | null>(null);
  const [panel, setPanel] = useState<(PanelFor & { key: number }) | null>(null);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [notice, setNotice] = useState<NoticeContent | null>(null);
  /** A booking the search found, until its day is here and its card opens. */
  const [found, setFound] = useState<CourtBooking | null>(null);
  const calendar = useRef<HTMLDivElement>(null);
  const notices = useRef(0);
  const title = useRef<HTMLHeadingElement>(null);

  function go(day: string) {
    setCard(null);
    setFound(null);
    const address = day === today ? window.location.pathname : `?date=${day}`;
    // Not a new step in the history: Back leaves the calendar instead of walking through the days.
    window.history.replaceState(null, "", address);
  }

  /**
   * Changes what the calendar shows after a change was saved, and says so. The card or the panel it was
   * made in closes, and the keyboard goes to the day's title.
   */
  function show(message: string, edit: (schedule: Schedule) => Schedule) {
    setCard(null);
    closePanel();
    change(edit);
    notices.current += 1;
    setNotice({ id: notices.current, message });
    title.current?.focus();
  }

  /** Opens the day of a booking the search found; its card follows once the day is on screen. */
  function openFound(booking: CourtBooking) {
    closePanel();
    go(bucharestDate(booking.startsAt));
    setFound(booking);
    // The day shown may be up to half a minute old.
    if (bucharestDate(booking.startsAt) === date) void reload();
  }
  useEffect(() => {
    if (!found || !schedule || bucharestDate(found.startsAt) !== date) return;
    const tile = calendar.current?.querySelector<HTMLElement>(`[data-item="${CSS.escape(found.id)}"]`);
    if (!tile) return;
    tile.scrollIntoView({ block: "center", inline: "center" });
    setFound(null);
    setCard({ kind: "booking", id: found.id, anchor: tile });
  }, [found, schedule, date]);

  const put = <T extends { id: string }>(list: T[], item: T) => [
    ...list.filter(({ id }) => id !== item.id),
    item,
  ];
  const without = <T extends { id: string }>(list: T[], item: T) => list.filter(({ id }) => id !== item.id);

  function openPanel(open: PanelFor) {
    setCard(null);
    setPanel({ ...open, key: (panel?.key ?? 0) + 1 });
  }

  function closePanel() {
    setPanel(null);
    setChosen(null);
  }

  /** "Rezervare": the next time a booking fits, from now on, on the day shown or the next one. */
  function addNext() {
    const { slotStepMinutes: step, lengthsMinutes } = venue.bookingRules;
    const length = Math.min(...lengthsMinutes);
    const start = date < today ? today : date;
    const [hour, minute] = bucharestTime(now.toISOString()).split(":").map(Number);
    const after = start === today ? hour * 60 + minute : 0;
    const tomorrow = addDays(start, 1);
    const free =
      nextFree(start === date && schedule ? schedule : emptyDay(venue, start), start, {
        after,
        step,
        length,
      }) ??
      (({ courtId, from }) => ({ courtId, from, date: tomorrow }))(
        nextFree(emptyDay(venue, tomorrow), tomorrow, { after: 0, step, length }) ?? {
          courtId: venue.courts[0].id,
          from: 9 * 60,
        },
      );
    openPanel({ mode: "new", date: start, length, ...free });
  }

  function edit(item: { booking: CourtBooking } | { block: CourtBlock }) {
    openPanel("booking" in item ? { mode: "booking", ...item } : { mode: "block", ...item });
  }

  const booking = card?.kind === "booking" && schedule?.bookings.find(({ id }) => id === card.id);
  const block = card?.kind === "block" && schedule?.blocks.find(({ id }) => id === card.id);
  const cardProps = card && {
    anchor: card.anchor,
    onClose: () => setCard(null),
    onStale: () => void reload(),
  };

  return (
    <>
      <div ref={calendar} className={styles.calendar}>
        <div className={styles.bar}>
          <IconButton icon="left" label={t.previousDay} onClick={() => go(addDays(date, -1))} />
          <IconButton icon="right" label={t.nextDay} onClick={() => go(addDays(date, 1))} />
          <h1 ref={title} tabIndex={-1} aria-live="polite">
            {dayTitle(date, language)}
          </h1>
          <Button onClick={() => go(today)}>{t.today}</Button>
          <BookingSearch onPick={openFound} />
          <Button
            variant="primary"
            icon="plus"
            className={styles.add}
            aria-haspopup="dialog"
            onClick={addNext}
          >
            {t.booking}
          </Button>
          {failed && (
            <div role="alert" className={styles.failed}>
              {t.notUpdated}
              <Button onClick={() => void reload()}>{t.tryAgain}</Button>
            </div>
          )}
        </div>
        <DayGrid
          date={date}
          now={now}
          label={spokenDate(date, language)}
          schedule={schedule ?? emptyDay(venue, date)}
          busy={!schedule}
          spot={{
            step: Math.max(30, venue.bookingRules.slotStepMinutes),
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
          chosen={chosen?.date === date ? chosen : undefined}
          onOpen={(item, anchor) => setCard({ ...item, anchor })}
          // An admin can still add a booking earlier today, but not on a day that has passed.
          onSpot={
            schedule && date >= today
              ? ({ courtId, from, to }) => openPanel({ mode: "new", courtId, date, from, length: to - from })
              : undefined
          }
        />
      </div>
      {panel && (
        <BookingPanel
          key={panel.key}
          open={panel}
          latest={
            panel.mode === "booking"
              ? schedule?.bookings.find(({ id }) => id === panel.booking.id)
              : panel.mode === "block"
                ? schedule?.blocks.find(({ id }) => id === panel.block.id)
                : undefined
          }
          schedule={schedule && { date, day: schedule }}
          today={today}
          onChoose={(next) => {
            setChosen(next);
            if (next.date !== date) go(next.date);
          }}
          onSaved={(saved, message) =>
            show(message, (day) =>
              "booking" in saved
                ? { ...day, bookings: put(day.bookings, saved.booking) }
                : { ...day, blocks: put(day.blocks, saved.block) },
            )
          }
          onRemoved={(removed, message) =>
            show(message, (day) =>
              "booking" in removed
                ? { ...day, bookings: without(day.bookings, removed.booking) }
                : { ...day, blocks: without(day.blocks, removed.block) },
            )
          }
          onStale={() => void reload()}
          onClose={closePanel}
        />
      )}
      {booking && cardProps && (
        <BookingCard
          key={booking.id}
          {...cardProps}
          booking={booking}
          onEdit={() => edit({ booking })}
          onChanged={(next) =>
            change((day) => ({
              ...day,
              bookings: day.bookings.map((one) => (one.id === next.id ? next : one)),
            }))
          }
          onCancelled={(cancelled) =>
            show(t.cancelled, (day) => ({ ...day, bookings: without(day.bookings, cancelled) }))
          }
        />
      )}
      {block && cardProps && (
        <BlockCard
          key={block.id}
          {...cardProps}
          block={block}
          onEdit={() => edit({ block })}
          onRemoved={() => show(t.unblocked, (day) => ({ ...day, blocks: without(day.blocks, block) }))}
        />
      )}
      <Notice notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}
