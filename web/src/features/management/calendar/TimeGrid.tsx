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
  DAY,
  openOn,
  wholeDay,
  dueFor,
  shownHours,
  spanOn,
  spotAt,
  timeOf,
  type CourtBlock,
  type CourtBooking,
  type Place,
  type Schedule,
  type Span,
} from "./day";

export type Opened = { kind: "booking" | "block"; id: string };
export type Spot = Span & Place;

/**
 * A column: a court on a day.
 * - `head` goes above it, as an h2;
 * - `label` ends what screen readers say for a booking in it, as the court, or the day in the week;
 * - `open`: new bookings can start in it. Not on a court taken out, and not on a day that has passed.
 */
export type Column = Place & { head: ReactNode; label: string; open: boolean };

/** An hour's name steps aside when the current time is written this close to it. */
const CLOSE = 14;

/** From and to as CSS lengths, for calendar.module.css. */
const placed = (shown: Span, span: Span): CSSProperties =>
  ({ "--at": (span.from - shown.from) / 60, "--long": (span.to - span.from) / 60 }) as CSSProperties;

/**
 * The calendar's grid: the hours on the left, a column for each court on the day (designs 1 to 7) or for
 * each day of a court's week (design 8), and the bookings and blocked times in them. An empty spot lights up
 * under the mouse. It is for the mouse and for fingers only; with the keyboard a new booking starts from
 * "Rezervare".
 *
 * @param narrow columns can be narrower, as the week's seven days.
 * @param small the whole week on a phone: only an overview, with bookings narrower than a finger.
 * @param onSpot a click on an empty spot of an open column.
 */
export function TimeGrid({
  columns,
  now,
  label,
  narrow,
  small,
  schedule,
  busy,
  spot: { step, length },
  opened,
  chosen,
  onOpen,
  onSpot,
}: {
  columns: Column[];
  now: Date;
  /** What it shows, for screen readers: the day, or the court and the week. */
  label: string;
  narrow?: boolean;
  small?: boolean;
  schedule: Schedule;
  /** The bookings are still on their way: the grid is grey, and nothing in it can be clicked. */
  busy: boolean;
  /** Empty spots start every `step` minutes and are `length` long where there is room. */
  spot: { step: number; length: number };
  opened: Opened | null;
  /**
   * The time the side panel is choosing, with `taken` when the court has something else then. `all`: on every court.
   * `around`: under the bookings, because they stay.
   */
  chosen?: Spot & { taken: boolean; around?: boolean; all?: boolean };
  onOpen: (item: Opened, anchor: HTMLElement) => void;
  onSpot: (spot: Spot) => void;
}) {
  const t = useMessages().management;
  const [hovered, setHovered] = useState<Spot | null>(null);
  const shown = shownHours(schedule, columns);
  const hours = (shown.to - shown.from) / 60;
  const clock = bucharestTime(now.toISOString());
  const [hour, minute] = clock.split(":").map(Number);
  const current = hour * 60 + minute;
  const today = bucharestDate(now.toISOString());
  // The line for the time now runs across today's columns: all of the day's, or one in the week.
  const todays = columns.flatMap((column, index) => (column.date === today ? [index] : []));
  const line = todays.length > 0 && current >= shown.from && current <= shown.to;
  const same = (a: Place | null | undefined, b: Place) => a?.courtId === b.courtId && a.date === b.date;

  // It opens with the time now in view.
  const scroller = useRef<HTMLDivElement>(null);
  const lineAt = useRef<HTMLDivElement>(null);
  const days = columns.map(({ date }) => date).join();
  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box) return;
    let put = -1;
    const show = () => {
      // Whoever scrolled is looking at something.
      if (put >= 0 && Math.abs(box.scrollTop - put) > 1) return resized.disconnect();
      const mark = lineAt.current;
      box.scrollTop = Math.max(0, mark ? mark.offsetTop - box.clientHeight * 0.75 : 0);
      put = box.scrollTop;
    };
    // The players' news and the day's total come later, above it, and leave it less room (COURTAL-427).
    const resized = new ResizeObserver(show);
    show();
    resized.observe(box);
    return () => resized.disconnect();
  }, [days]);

  const itemsIn = <T extends CourtBooking | CourtBlock>(items: T[], { courtId, date }: Place) =>
    items.flatMap((item) => {
      const span = item.courtId === courtId ? spanOn(date, item) : null;
      return span ? [{ item, span }] : [];
    });

  function spotUnder(event: MouseEvent<HTMLElement>, column: Column): Spot | null {
    const box = event.currentTarget.getBoundingClientRect();
    const at = shown.from + ((event.clientY - box.top) / box.height) * (shown.to - shown.from);
    const taken = [...itemsIn(schedule.bookings, column), ...itemsIn(schedule.blocks, column)].map(
      ({ span }) => span,
    );
    const spot = spotAt(at, { taken, shown, step, length });
    return spot && { ...spot, courtId: column.courtId, date: column.date };
  }

  function hover(event: PointerEvent<HTMLElement>, column: Column) {
    // A finger has nothing to hover with: its first tap is the click.
    const next = event.pointerType === "touch" ? null : spotUnder(event, column);
    const key = (spot: Spot | null) => (spot ? `${spot.courtId} ${spot.date} ${spot.from} ${spot.to}` : "");
    if (key(next) !== key(hovered)) setHovered(next);
  }

  /** A booking or a block, in its column. */
  function tile(
    index: number,
    item: CourtBooking | CourtBlock,
    span: Span,
    {
      kind,
      tone,
      name,
      noShow,
      children,
    }: { kind: Opened["kind"]; tone: string; name: string; noShow?: boolean; children: ReactNode },
  ) {
    const visible = { from: Math.max(span.from, shown.from), to: Math.min(span.to, shown.to) };
    if (visible.from >= visible.to) return null;
    const time = wholeDay(item) ? t.allDay : `${bucharestTime(item.startsAt)}-${bucharestTime(item.endsAt)}`;
    return (
      <button
        // A booking past midnight is in two columns of the week.
        key={`${item.id}@${columns[index].date}`}
        type="button"
        className={styles.tile}
        // For the search, which opens the card of a booking it found (CalendarView.tsx).
        data-item={item.id}
        data-tone={tone}
        data-no-show={noShow || undefined}
        // Too low for a second line: the marks go beside the name.
        data-short={visible.to - visible.from < 60 || undefined}
        // Half an hour is half as high as a 44 px target, and there is always the search (COURTAL-240).
        data-small-target-ok={small || visible.to - visible.from < 60 || undefined}
        // Both lines: without the second, something placed freely reaches to the last column.
        style={{ gridColumn: `${index + 2} / ${index + 3}`, ...placed(shown, visible) }}
        aria-label={`${name}, ${time}, ${columns[index].label}`}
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
      {/* An empty grid would look like a free day (COURTAL-327). */}
      {busy && (
        <p role="status" className={styles.loading}>
          {t.loading}
        </p>
      )}
      <div
        className={styles.grid}
        data-loading={busy || undefined}
        data-narrow={narrow || undefined}
        style={{ "--courts": columns.length, "--hours": hours } as CSSProperties}
      >
        <div className={styles.corner} />
        {columns.map((column, index) => {
          const day = schedule.days.find((entry) => same(entry, column));
          return (
            <div key={index} className={styles.court} style={{ gridColumn: index + 2 }}>
              {column.head}
              {day && day.hours.length === 0 && (
                <span title={day.closedReason ?? undefined}>{day.closedReason || t.closed}</span>
              )}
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

        {columns.map((column, index) => {
          const open =
            column.open && schedule.courts.some((court) => court.id === column.courtId && court.active);
          return (
            <div key={index} className={styles.column} style={{ gridColumn: index + 2 }}>
              <div
                className={styles.spots}
                data-open={open || undefined}
                // For the side panel, which stays open and takes the time clicked here (BookingPanel.tsx).
                data-spots={open || undefined}
                {...(open
                  ? {
                      onPointerMove: (event: PointerEvent<HTMLElement>) => hover(event, column),
                      onPointerLeave: () => setHovered(null),
                      onClick: (event: MouseEvent<HTMLElement>) => {
                        const spot = spotUnder(event, column);
                        if (spot) onSpot(spot);
                      },
                    }
                  : {})}
              >
                {closedIn(shown, openOn(schedule, column.courtId, column.date)).map((span) => (
                  <div key={span.from} className={styles.closed} style={placed(shown, span)} />
                ))}
                {chosen && (same(chosen, column) || (chosen.all && open && chosen.date === column.date)) && (
                  <div
                    className={styles.chosen}
                    data-chosen=""
                    data-taken={chosen.taken || undefined}
                    data-around={chosen.around || undefined}
                    style={placed(shown, {
                      from: Math.max(chosen.from, shown.from),
                      to: Math.min(chosen.to, shown.to),
                    })}
                  >
                    {/* Never over another customer's name, which is at the top of theirs: the form says the hours. */}
                    {chosen.taken &&
                    [...itemsIn(schedule.bookings, column), ...itemsIn(schedule.blocks, column)].some(
                      ({ span }) => Math.abs(span.from - chosen.from) < 30,
                    )
                      ? null
                      : chosen.from === 0 && chosen.to === DAY
                        ? t.allDay
                        : `${timeOf(chosen.from)}-${timeOf(chosen.to)}`}
                  </div>
                )}
                {open && hovered && same(hovered, column) && (
                  <div className={styles.spot} style={placed(shown, hovered)}>
                    <Icon name="plus" size={16} weight={2.5} />
                    {timeOf(hovered.from)}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {Array.from({ length: hours + 1 }, (_, i) => (
          <div
            key={i}
            className={styles.hourLine}
            style={placed(shown, { from: shown.from + i * 60, to: shown.from + i * 60 })}
          />
        ))}

        {columns.flatMap((column, index) => [
          ...itemsIn(schedule.bookings, column).map(({ item: booking, span }) => {
            const who = booking.customerName ?? t.noName;
            // One of 0 lei has nothing to collect, and no sum to show (COURTAL-362).
            const due = dueFor(booking);
            const sum = format(t.lei, { n: due });
            // What the staff want to know before opening it (COURTAL-332): the icon, and what it says.
            const marks = [
              booking.source !== "manual" && (["phone", t.markPlayer] as const),
              booking.member && (["member", t.markMember] as const),
              booking.note !== null && (["note", t.markNote] as const),
            ].filter((mark) => mark !== false);
            return tile(index, booking, span, {
              kind: "booking",
              tone: booking.paid ? "paid" : "due",
              name: [
                who,
                // Right after the name, as it is seen.
                ...(booking.noShow ? [t.noShow] : []),
                booking.paid ? t.paid : due === 0 ? t.nothingToCollect : `${sum} ${t.toCollect}`,
                ...marks.map(([, says]) => says),
              ].join(", "),
              noShow: booking.noShow,
              children: (
                <>
                  <span className={styles.name}>{who}</span>
                  {marks.length > 0 && (
                    <span className={styles.marks}>
                      {marks.map(([icon]) => (
                        <Icon key={icon} name={icon} size={14} />
                      ))}
                    </span>
                  )}
                  {booking.noShow && <span>{t.noShow}</span>}
                  {booking.paid ? (
                    <Icon name="check" size={17} weight={2.4} />
                  ) : (
                    due > 0 && !booking.noShow && <span>{sum}</span>
                  )}
                </>
              ),
            });
          }),
          ...itemsIn(schedule.blocks, column).map(({ item: block, span }) =>
            tile(index, block, span, {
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
            style={{
              gridColumn: `${todays[0] + 2} / ${todays[todays.length - 1] + 3}`,
              ...placed(shown, { from: current, to: current }),
            }}
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
}
