"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import { TextInput } from "@/components/controls";
import { useMessages } from "@/i18n/client";
import { browserApi } from "@/lib/api/browser";

import styles from "./organise.module.css";

/** A venue the search suggests: its id and its full name. */
export type VenueChoice = { id: string; name: string };

/** How long typing must pause before the venues are asked for. */
const TYPING_PAUSE_MS = 150;
/** The longest text the API searches for (`q` of GET /api/v1/venues). */
const MAX_QUERY = 60;

/**
 * The venue of a game with a court (COURTAL-130): a search field that suggests venues from the first
 * letter typed. Only venues that host the sport in the city are suggested, each with its full name, from
 * `GET /api/v1/venues?cityId=&sportId=&q=`, which ignores case and accents. A place that is not in the
 * list stays as typed.
 *
 * It is a combobox with a listbox: the arrow keys move through the suggestions, Enter chooses one and
 * Escape puts them away. The suggestions are part of the page, under the field, so the phone's keyboard
 * never covers them.
 */
export function VenueSearch({
  cityId,
  sportId,
  text,
  venueId,
  invalid = false,
  describedBy,
  onType,
  onPick,
}: {
  cityId: string;
  sportId: string;
  /** What the field holds: the chosen venue's name, or what was typed. */
  text: string;
  /** The chosen venue, or null while typing. */
  venueId: string | null;
  invalid?: boolean;
  /** The id of the line that says what is missing. */
  describedBy?: string;
  onType(text: string): void;
  onPick(venue: VenueChoice): void;
}) {
  const t = useMessages().organise;
  const id = useId();
  const query = text.trim();
  const searching = venueId === null && query.length > 0 && query.length <= MAX_QUERY;
  const scope = `${cityId}|${sportId}`;

  // The venues found for the text.
  const [found, setFound] = useState<{ scope: string; query: string; items: VenueChoice[] }>();
  useEffect(() => {
    if (!searching) return;
    let current = true;
    const timer = window.setTimeout(() => {
      browserApi()
        .GET("/api/v1/venues", { params: { query: { cityId, sportId, q: query } } })
        .then(({ data }) => {
          if (!current || !data) return;
          setFound({ scope, query, items: data.items.map((venue) => ({ id: venue.id, name: venue.name })) });
        })
        .catch(() => {});
    }, TYPING_PAUSE_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [searching, scope, cityId, sportId, query]);

  const [focused, setFocused] = useState(false);
  /** The text whose suggestions Escape put away. They come back with the next letter. */
  const [putAway, setPutAway] = useState<string | null>(null);
  /** The suggestion the arrow keys are on, for the list it was counted in. */
  const [marked, setMarked] = useState<{ query: string; index: number }>();

  // What was found for a shorter or longer version of the text stays until the new answer is here; what
  // was found for another text, sport or city does not.
  const folded = query.toLocaleLowerCase();
  const before = found?.query.toLocaleLowerCase() ?? "";
  const related = found?.scope === scope && (folded.startsWith(before) || before.startsWith(folded));
  const items = searching && found && related ? found.items : [];
  const open = focused && items.length > 0 && putAway !== query;
  const active =
    open && marked && marked.query === found?.query && marked.index < items.length ? marked.index : -1;

  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (active < 0) return;
    list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function move(by: 1 | -1) {
    if (!found) return;
    const next = active < 0 ? (by === 1 ? 0 : items.length - 1) : (active + by + items.length) % items.length;
    setMarked({ query: found.query, index: next });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!open) {
        setPutAway(null);
        return;
      }
      event.preventDefault();
      move(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (active >= 0) onPick(items[active]);
      // With nothing marked, Enter keeps what was typed and puts the phone's keyboard away.
      else event.currentTarget.blur();
    } else if (event.key === "Escape" && open) {
      // Only the suggestions go: the sheet stays open.
      event.preventDefault();
      event.stopPropagation();
      setPutAway(query);
    }
  }

  return (
    <div className={styles.venueSearch}>
      <TextInput
        label={t.venue}
        hideLabel
        role="combobox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${id}-option-${active}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
        placeholder={t.venueName}
        maxLength={100}
        value={text}
        onChange={(event) => onType(event.target.value)}
        onKeyDown={onKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      {open ? (
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          aria-label={t.venueSuggestions}
          className={styles.suggestions}
        >
          {items.map((venue, index) => (
            <li
              key={venue.id}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={index === active}
              className={styles.suggestion}
              // The field keeps the focus, so the suggestions are still there when the tap lands.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onPick(venue)}
            >
              {venue.name}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
