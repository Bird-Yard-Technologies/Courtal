"use client";

import { useEffect, useId, useState, type KeyboardEvent } from "react";

import { useLanguage, useMessages } from "@/i18n/client";
import { bucharestDate, bucharestTime } from "@/lib/dates";
import type { Language } from "@/lib/language";

import { Icon } from "../ui";
import styles from "./search.module.css";
import { dayTitle, type CourtBooking } from "./day";
import { findBookings, FOUND, FOUND_MORE, FOUND_MOST } from "./schedule";

/** How long typing must pause before the bookings are asked for. */
const TYPING_PAUSE_MS = 200;
/** The shortest and longest text the API searches for. */
const SHORTEST = 2;
const LONGEST = 60;

/** A result's second line: "Joi, 17 dec, 19:00-20:30, Teren 2". */
export function resultLine(
  booking: Pick<CourtBooking, "startsAt" | "endsAt" | "courtName">,
  language: Language,
): string {
  const day = dayTitle(bucharestDate(booking.startsAt), language);
  return `${day}, ${bucharestTime(booking.startsAt)}-${bucharestTime(booking.endsAt)}, ${booking.courtName}`;
}

/**
 * "Caută un nume" (COURTAL-240): finds a booking by a part of the name or the phone number as it is typed,
 * those to come first. What is typed goes in the body of the call, never in an address: it can be a phone
 * number. It is a combobox with a list under it: the arrows move through the list, Enter opens a booking and
 * Escape puts the list away.
 */
export function BookingSearch({
  short,
  onPick,
}: {
  /** There is little room, next to the side panel. */
  short?: boolean;
  onPick: (booking: CourtBooking) => void;
}) {
  const t = useMessages().management;
  const language = useLanguage();
  const id = useId();
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  /** The text whose list Escape put away. It comes back with the next letter. */
  const [putAway, setPutAway] = useState<string | null>(null);
  /** What was found, for which text; `items` is null when it could not be asked. */
  const [found, setFound] = useState<{ query: string; items: CourtBooking[] | null; more: boolean }>();
  /** The row the arrows are on, for the text it was counted in: the same answer again keeps it. */
  const [mark, setMark] = useState<{ query: string; index: number }>();
  /** How many to ask for, once more of them were wanted for this text. */
  const [wanted, setWanted] = useState<{ query: string; limit: number }>();
  const query = text.trim();
  const limit = wanted?.query === query ? wanted.limit : FOUND;
  const searching = query.length >= SHORTEST;

  useEffect(() => {
    if (!searching) return;
    let current = true;
    const timer = setTimeout(
      () => {
        void findBookings(query, undefined, limit).then((answer) => {
          if (current) setFound({ query, items: answer?.items ?? null, more: answer?.more ?? false });
        });
      },
      limit > FOUND ? 0 : TYPING_PAUSE_MS,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, searching, limit]);

  // While a longer text is on its way, the list for the shorter one stays instead of blinking.
  const items = searching ? found?.items : undefined;
  const answered = searching && found?.query === query;
  const open = focused && searching && !!found && putAway !== query;
  const list = open && items?.length ? items : [];
  const marked = mark && mark.query === found?.query && mark.index < list.length ? mark.index : -1;
  const note = open && answered && !items?.length ? (items ? t.searchNobody : t.actionFailed) : null;

  function pick(booking: CourtBooking) {
    setText("");
    setFound(undefined);
    onPick(booking);
  }

  const canShowMore = !!found?.more && answered && limit < FOUND_MOST;
  const showMore = () => setWanted({ query, limit: Math.min(limit + FOUND_MORE, FOUND_MOST) });

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && list.length) {
      event.preventDefault();
      const by = event.key === "ArrowDown" ? 1 : -1;
      if (by === 1 && marked === list.length - 1 && canShowMore && found) {
        // On to the next one, which is marked once it arrives.
        setMark({ query: found.query, index: list.length });
        showMore();
        return;
      }
      const index = marked < 0 ? (by === 1 ? 0 : list.length - 1) : (marked + by + list.length) % list.length;
      if (found) setMark({ query: found.query, index });
    } else if (event.key === "Enter" && list.length) {
      event.preventDefault();
      // With one booking found there is nothing to choose from.
      const booking = list[marked] ?? (answered && list.length === 1 ? list[0] : undefined);
      if (booking) pick(booking);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setPutAway(query);
    }
  }

  return (
    <div className={styles.search} role="search">
      <Icon name="search" size={18} />
      <input
        type="text"
        role="combobox"
        aria-label={t.searchLabel}
        aria-expanded={list.length > 0}
        aria-controls={list.length ? `${id}-list` : undefined}
        aria-autocomplete="list"
        aria-activedescendant={list[marked] ? `${id}-${marked}` : undefined}
        placeholder={short ? t.searchShort : t.search}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        maxLength={LONGEST}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setPutAway(null);
        }}
        onKeyDown={onKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      {list.length ? (
        <div className={styles.results}>
          <ul id={`${id}-list`} role="listbox" aria-label={t.searchResults}>
            {list.map((booking, index) => (
              <li
                key={booking.id}
                id={`${id}-${index}`}
                ref={index === marked ? (row) => row?.scrollIntoView({ block: "nearest" }) : undefined}
                role="option"
                aria-selected={index === marked}
                // The field keeps the focus, so the list is still there when the click lands.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(booking)}
              >
                <b>{booking.customerName ?? t.noName}</b>{" "}
                <span>
                  {resultLine(booking, language)}
                  {booking.status === "cancelled" && `. ${t.searchCancelled}`}
                </span>
              </li>
            ))}
          </ul>
          {found?.more && limit >= FOUND_MOST && <p className={styles.more}>{t.searchMore}</p>}
          {found?.more && limit < FOUND_MOST && (
            <button
              type="button"
              className={styles.showMore}
              // The arrows get there too; the field keeps the focus.
              tabIndex={-1}
              onMouseDown={(event) => event.preventDefault()}
              onClick={showMore}
            >
              {t.searchShowMore}
            </button>
          )}
        </div>
      ) : null}
      <p role="status" className={note ? `${styles.results} ${styles.note}` : styles.quiet}>
        {note}
      </p>
    </div>
  );
}
