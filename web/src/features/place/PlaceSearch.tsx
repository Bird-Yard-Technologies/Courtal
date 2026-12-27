"use client";

import { useEffect, useId, useRef, useState } from "react";

import { showToast } from "@/components/chrome";
import { Button, TextInput } from "@/components/controls";
import { useMessages } from "@/i18n/client";
import { browserApi } from "@/lib/api/browser";
import { askLocation } from "@/features/find/location";

import { MATCHES, MAX_QUERY, placeLine, searchable, type Place } from "./place";
import { locatePlace, setMyPlace } from "./place-api";
import styles from "./place.module.css";

/** How long typing must pause before the places are asked for. */
const TYPING_PAUSE_MS = 150;

/**
 * Choosing a place (decision D5): "Use my location" first, which asks the browser for the device's
 * location and sets the player's place from it, then a search field with the matching towns and communes
 * below it, each with its county, like the venue search (D25).
 *
 * - `mine`: a match picked from the search becomes the player's place too.
 * - `choose` (the "Where" of Organise and a group): a match is only chosen for that form. The location
 *   still sets the player's place, since it is where they are.
 * - `once` (the "Where" of Find a match): nothing is kept, not even the location (decision D7).
 *
 * When the location is refused or outside Romania, a line says so and the search field takes the focus.
 */
export function PlaceSearch({
  mode,
  onPicked,
  autoFocus = false,
}: {
  mode: "mine" | "choose" | "once";
  /** `location` is the device's, when the place was found from it. */
  onPicked: (place: Place, location?: { lat: number; lng: number }) => void;
  autoFocus?: boolean;
}) {
  const t = useMessages().place;
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const focusField = () => root.current?.querySelector("input")?.focus();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"locating" | "saving" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const query = text.trim();
  const asks = searchable(query);

  const [found, setFound] = useState<{ query: string; items: Place[] } | { query: string; failed: true }>();
  useEffect(() => {
    if (!asks) return;
    let current = true;
    const timer = window.setTimeout(() => {
      browserApi()
        .GET("/api/v1/places", { params: { query: { q: query, limit: MATCHES } } })
        .then(({ data }) => {
          if (current) setFound(data ? { query, items: data.items } : { query, failed: true });
        })
        .catch(() => {
          if (current) setFound({ query, failed: true });
        });
    }, TYPING_PAUSE_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [asks, query]);

  // What was found for this text: an older answer does not stay under a new text.
  const answer = asks && found && found.query === query ? found : undefined;
  const items = answer && "items" in answer ? answer.items : [];

  async function fromLocation() {
    if (busy) return;
    setBusy("locating");
    setNote(null);
    const location = await askLocation();
    if (!location) {
      setBusy(null);
      setNote(t.locationOff);
      focusField();
      return;
    }
    const result = mode === "once" ? await locatePlace(location) : await setMyPlace({ location });
    setBusy(null);
    const place = result.ok ? ("place" in result ? result.place : result.me.place) : null;
    if (place) {
      onPicked(place, location);
    } else if (!result.ok && result.why === "outside") {
      setNote(t.outside);
      focusField();
    } else {
      showToast(t.failed);
    }
  }

  async function pick(place: Place) {
    if (busy) return;
    if (mode !== "mine") {
      onPicked(place);
      return;
    }
    setBusy("saving");
    const result = await setMyPlace({ placeId: place.id });
    setBusy(null);
    if (result.ok) onPicked(result.me.place ?? place);
    else showToast(t.failed);
  }

  return (
    <div ref={root} className={styles.search} aria-busy={busy !== null || undefined}>
      <Button
        variant="white"
        size="medium"
        fullWidth
        className={styles.locate}
        disabled={busy !== null}
        onClick={() => void fromLocation()}
      >
        <PinIcon />
        {busy === "locating" ? t.locating : t.useLocation}
      </Button>
      {note ? (
        <p className={styles.note} role="status">
          {note}
        </p>
      ) : null}
      <TextInput
        label={t.search}
        className={styles.field}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        autoFocus={autoFocus}
        placeholder={t.searchHint}
        maxLength={MAX_QUERY}
        aria-controls={`${id}-matches`}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div id={`${id}-matches`} aria-live="polite">
        {items.length ? (
          <ul className={styles.matches} aria-label={t.matches}>
            {items.map((place) => (
              <li key={place.id}>
                <button
                  type="button"
                  className={styles.match}
                  disabled={busy !== null}
                  onClick={() => void pick(place)}
                >
                  <span className={styles.matchName}>{place.name}</span>
                  <span className={styles.matchLine}>{placeLine(place, t)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : answer && "items" in answer ? (
          <p className={styles.note}>{t.noMatch}</p>
        ) : answer ? (
          <p className={styles.note}>{t.searchFailed}</p>
        ) : null}
      </div>
    </div>
  );
}

function PinIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle cx="12" cy="9.5" r="2.5" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
