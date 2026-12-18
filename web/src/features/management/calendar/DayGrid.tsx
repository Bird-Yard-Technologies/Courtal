"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

import { format } from "@/i18n";
import { useMessages } from "@/i18n/client";
import { bucharestDate, bucharestTime } from "@/lib/dates";

import { Icon } from "../ui";
import styles from "./calendar.module.css";
import {
  closedIn,
  openOn,
  shownHours,
  spanOn,
  spotAt,
  timeOf,
  type CourtBlock,
  type CourtBooking,
  type Schedule,
  type Span,
} from "./day";

export type Opened = { kind: "booking" | "block"; id: string };
export type Spot = Span & { courtId: string };

/** An hour's name steps aside when the current time is written this close to it. */
const CLOSE = 14;

/** From and to as CSS lengths, for calendar.module.css. */
const placed = (shown: Span, span: Span): CSSProperties =>
  ({ "--at": (span.from - shown.from) / 60, "--long": (span.to - span.from) / 60 }) as CSSProperties;

/**
 * The day: a column for each court, the hours on the left, and everything on the courts. An empty spot
 * lights up under the mouse. It is for the mouse and for fingers only; with the keyboard a new booking
 * starts from a button (COURTAL-238).
 *
 * @param onSpot a click on an empty spot. Leave it out on a day nothing can be added to.
 */
export function DayGrid({
  date,
  now,
  label,
  schedule,
  busy,
  spot: { step, length },
  opened,
  chosen,
  onOpen,
  onSpot,
}: {
  date: string;
  now: Date;
  /** The day, for screen readers. */
  label: string;
  schedule: Schedule;
  /** The bookings are still on their way. */
  busy: boolean;
  /** Empty spots start every `step` minutes and are `length` long where there is room. */
  spot: { step: number; length: number };
  opened: Opened | null;
  /** The time the side panel is choosing, with `taken` when the court has something else then. */
  chosen?: Spot & { taken: boolean };
  onOpen: (item: Opened, anchor: HTMLElement) => void;
  onSpot?: (spot: Spot) => void;
}) {
  const t = useMessages().management;
  const [hovered, setHovered] = useState<Spot | null>(null);
  const shown = shownHours(schedule, date);
  const hours = (shown.to - shown.from) / 60;
  const clock = bucharestTime(now.toISOString());
  const [hour, minute] = clock.split(":").map(Number);
  const current = hour * 60 + minute;
  const isToday = bucharestDate(now.toISOString()) === date;
  const line = isToday && current >= shown.from && current <= shown.to;

  // The day opens with the current time in view.
  const scroller = useRef<HTMLDivElement>(null);
  const lineAt = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const [box, mark] = [scroller.current, lineAt.current];
    if (!box) return;
    const below = mark ? mark.offsetTop - box.clientHeight * 0.75 : 0;
    box.scrollTop = Math.max(0, below);
  }, [date]);

  const takenOn = (courtId: string) =>
    [...schedule.bookings, ...schedule.blocks]
      .filter((item) => item.courtId === courtId)
      .map((item) => spanOn(date, item))
      .filter((span) => span !== null);

  function spotUnder(event: MouseEvent<HTMLElement>, courtId: string): Spot | null {
    const box = event.currentTarget.getBoundingClientRect();
    const at = shown.from + ((event.clientY - box.top) / box.height) * (shown.to - shown.from);
    const spot = spotAt(at, { taken: takenOn(courtId), shown, step, length });
    return spot && { ...spot, courtId };
  }

  function hover(event: PointerEvent<HTMLElement>, courtId: string) {
    // A finger has nothing to hover with: its first tap is the click.
    const next = event.pointerType === "touch" ? null : spotUnder(event, courtId);
    if (next?.from !== hovered?.from || next?.to !== hovered?.to || next?.courtId !== hovered?.courtId) {
      setHovered(next);
    }
  }

  /** A booking or a block, in its court's column. */
  function tile(
    item: CourtBooking | CourtBlock,
    { kind, tone, name, children }: { kind: Opened["kind"]; tone: string; name: string; children: ReactNode },
  ) {
    const span = spanOn(date, item);
    const column = schedule.courts.findIndex((court) => court.id === item.courtId);
    if (!span || column < 0) return null;
    const visible = { from: Math.max(span.from, shown.from), to: Math.min(span.to, shown.to) };
    const time = `${bucharestTime(item.startsAt)}-${bucharestTime(item.endsAt)}`;
    return (
      <button
        key={item.id}
        type="button"
        className={styles.tile}
        // For the search, which opens the card of a booking it found (DayView.tsx).
        data-item={item.id}
        data-tone={tone}
        // Half an hour is half as high as a 44 px target, and there is always the search (COURTAL-240).
        data-small-target-ok={visible.to - visible.from < 60 || undefined}
        // Both lines: without the second, something placed freely reaches to the last column.
        style={{ gridColumn: `${column + 2} / ${column + 3}`, ...placed(shown, visible) }}
        aria-label={`${name}, ${time}, ${schedule.courts[column].name}`}
        aria-haspopup="dialog"
        aria-expanded={opened?.kind === kind && opened.id === item.id}
        onClick={(event) => onOpen({ kind, id: item.id }, event.currentTarget)}
      >
        {children}
      </button>
    );
  }

  return (
    <div
      ref={scroller}
      className={styles.scroller}
      role="region"
      aria-label={label}
      aria-busy={busy || undefined}
      tabIndex={0}
    >
      <div
        className={styles.grid}
        style={{ "--courts": schedule.courts.length, "--hours": hours } as CSSProperties}
      >
        <div className={styles.corner} />
        {schedule.courts.map((court, index) => {
          const day = schedule.days.find((entry) => entry.courtId === court.id && entry.date === date);
          return (
            <div key={court.id} className={styles.court} style={{ gridColumn: index + 2 }}>
              <h2>{court.name}</h2>
              {day && day.hours.length === 0 && <span>{day.closedReason || t.closed}</span>}
            </div>
          );
        })}

        <div className={styles.times} aria-hidden="true">
          {Array.from({ length: hours + 1 }, (_, i) => shown.from + i * 60).map((at) =>
            line && Math.abs(at - current) < CLOSE ? null : (
              <span key={at} style={placed(shown, { from: at, to: at })}>
                {timeOf(at)}
              </span>
            ),
          )}
          {line && (
            <b className={styles.now} style={placed(shown, { from: current, to: current })}>
              {clock}
            </b>
          )}
        </div>

        {schedule.courts.map((court, index) => (
          <div key={court.id} className={styles.column} style={{ gridColumn: index + 2 }}>
            <div
              className={styles.spots}
              data-open={(onSpot && court.active) || undefined}
              {...(onSpot && court.active
                ? {
                    onPointerMove: (event: PointerEvent<HTMLElement>) => hover(event, court.id),
                    onPointerLeave: () => setHovered(null),
                    onClick: (event: MouseEvent<HTMLElement>) => {
                      const spot = spotUnder(event, court.id);
                      if (spot) onSpot(spot);
                    },
                  }
                : {})}
            >
              {closedIn(shown, openOn(schedule, court.id, date)).map((span) => (
                <div key={span.from} className={styles.closed} style={placed(shown, span)} />
              ))}
              {chosen?.courtId === court.id && (
                <div
                  className={styles.chosen}
                  data-taken={chosen.taken || undefined}
                  style={placed(shown, chosen)}
                >
                  {timeOf(chosen.from)}-{timeOf(chosen.to)}
                </div>
              )}
              {onSpot && hovered?.courtId === court.id && (
                <div className={styles.spot} style={placed(shown, hovered)}>
                  <Icon name="plus" size={16} weight={2.5} />
                  {timeOf(hovered.from)}
                </div>
              )}
            </div>
          </div>
        ))}
        {Array.from({ length: hours + 1 }, (_, i) => (
          <div
            key={i}
            className={styles.hourLine}
            style={placed(shown, { from: shown.from + i * 60, to: shown.from + i * 60 })}
          />
        ))}

        {schedule.courts.flatMap((court) => [
          ...schedule.bookings
            .filter((booking) => booking.courtId === court.id)
            .map((booking) => {
              const who = booking.customerName ?? t.noName;
              const sum = format(t.lei, { n: booking.priceRon });
              return tile(booking, {
                kind: "booking",
                tone: booking.paid ? "paid" : "due",
                name: `${who}, ${booking.paid ? t.paid : `${sum} ${t.toCollect}`}`,
                children: (
                  <>
                    <span className={styles.name}>{who}</span>
                    {booking.paid ? <Icon name="check" size={17} weight={2.4} /> : <span>{sum}</span>}
                  </>
                ),
              });
            }),
          ...schedule.blocks
            .filter((block) => block.courtId === court.id)
            .map((block) =>
              tile(block, {
                kind: "block",
                tone: "blocked",
                name: `${t.blocked}, ${t[block.reason]}`,
                children: (
                  <>
                    <span className={styles.name}>{t[block.reason]}</span>
                    <Icon name="lock" size={16} />
                  </>
                ),
              }),
            ),
        ])}
        {line && (
          <div
            ref={lineAt}
            className={styles.nowLine}
            style={placed(shown, { from: current, to: current })}
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
}
