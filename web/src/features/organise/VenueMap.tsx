"use client";

import { useEffect, useRef, useState } from "react";

import { useLanguage, useMessages } from "@/i18n/client";
import { browserApi } from "@/lib/api/browser";

import { MAPS_KEY, onMapRefused, sharedMap, showPins, type LatLng, type SharedMap } from "./google-maps";
import styles from "./organise.module.css";
import type { VenueChoice } from "./VenueSearch";

type Pin = VenueChoice & { location: LatLng };

const ZOOM_ON_VENUE = 15;

/**
 * The map above the venue search (COURTAL-130, decision D25): Google's map with a pin for each venue that
 * hosts the sport in the city. Choosing a venue centres the map on it, and a tap on a pin chooses that
 * venue. Everything the map does can also be done from the search field.
 *
 * - The venues are read when the sheet opens, so that the map's place is kept before the step is reached
 *   and the search field does not move under a finger. Nothing of Google's is loaded, and no map load is
 *   counted, until the step is on screen and a venue has a location.
 * - The pins use our own coordinates, from the venues API (OpenStreetMap), credited under the map.
 *   Venues without a location have no pin.
 * - When today's map loads are used up, one line says the map is back tomorrow.
 * - Without a key (see google-maps.ts) it shows nothing.
 */
export function VenueMap({
  open,
  cityId,
  sportId,
  chosenId,
  onPick,
}: {
  /** Whether the sheet is open. */
  open: boolean;
  cityId: string;
  sportId: string;
  /** The venue chosen in the search, or null. */
  chosenId: string | null;
  onPick(venue: VenueChoice): void;
}) {
  const language = useLanguage();
  const t = useMessages().organise;
  const scope = `${cityId}|${sportId}`;

  // 1. Whether the map's place is on screen now, any part of it, and whether it ever was.
  const sentinel = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [reached, setReached] = useState(false);
  useEffect(() => {
    const element = sentinel.current;
    if (!element || !MAPS_KEY) return;
    const observer = new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting);
      if (entry.isIntersecting) setReached(true);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // 2. The venues of the sport and city that have a location.
  const [loaded, setLoaded] = useState<{ scope: string; pins: Pin[] }>();
  useEffect(() => {
    if (!open || !MAPS_KEY) return;
    let current = true;
    browserApi()
      .GET("/api/v1/venues", { params: { query: { cityId, sportId } } })
      .then(({ data }) => {
        if (!current || !data) return;
        const pins = data.items.flatMap((venue): Pin[] =>
          venue.location ? [{ id: venue.id, name: venue.name, location: venue.location }] : [],
        );
        setLoaded({ scope, pins });
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [open, scope, cityId, sportId]);
  const pins = loaded?.scope === scope ? loaded.pins : undefined;
  const hasPins = !!pins?.length;

  // 3. The map, once there is something to show on it.
  const [answer, setAnswer] = useState<SharedMap | "limit" | "failed">();
  const wanted = reached && hasPins;
  const firstPin = pins?.[0]?.location;
  useEffect(() => {
    if (!wanted || !firstPin || answer) return;
    let current = true;
    void sharedMap(language, firstPin).then((result) => current && setAnswer(result));
    return () => {
      current = false;
    };
  }, [wanted, firstPin, answer, language]);
  useEffect(() => onMapRefused(() => setAnswer("failed")), []);
  const map = typeof answer === "object" ? answer : undefined;

  // 4. The map's element goes into this frame whenever the step comes on screen: the Organise and the
  // Edit game sheets share one map.
  const frame = useRef<HTMLDivElement>(null);
  const [attached, setAttached] = useState(0);
  useEffect(() => {
    if (!map || !inView || !frame.current || map.element.parentElement === frame.current) return;
    frame.current.replaceChildren(map.element);
    setAttached((n) => n + 1);
  }, [map, inView]);

  // 5. A pin per venue, and the whole city's venues in view.
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  });
  useEffect(() => {
    if (!map || !pins || !attached || map.element.parentElement !== frame.current) return;
    showPins(map, pins, (pin) => pick.current({ id: pin.id, name: pin.name }));
  }, [map, pins, attached]);

  // 6. The chosen venue in the middle. A venue without a location leaves the map where it is.
  const chosen = chosenId ? pins?.find((pin) => pin.id === chosenId)?.location : undefined;
  useEffect(() => {
    if (!map || !chosen || !attached || map.element.parentElement !== frame.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // A jump instead of a glide.
      map.map.setZoom(Math.max(map.map.getZoom() ?? 0, ZOOM_ON_VENUE));
      map.map.setCenter(chosen);
    } else {
      map.map.panTo(chosen);
      if ((map.map.getZoom() ?? 0) < ZOOM_ON_VENUE) map.map.setZoom(ZOOM_ON_VENUE);
    }
  }, [map, chosen, attached]);

  if (!MAPS_KEY) return null;
  // The space is kept from the moment the venues are known, and while another sport's or city's venues
  // are on their way, so the search field does not jump twice.
  const changing = loaded !== undefined && loaded.scope !== scope;
  const showing = map ? hasPins || changing : hasPins && answer === undefined;
  return (
    <div
      ref={sentinel}
      className={styles.mapSentinel}
      data-venue-map={answer === undefined ? "waiting" : map ? "on" : answer}
    >
      {hasPins && answer === "limit" ? <p className={styles.mapLine}>{t.mapTomorrow}</p> : null}
      <div className={styles.mapBox} hidden={!showing}>
        {/* Google draws what is inside: its own links are smaller than a tap target. */}
        <div
          ref={frame}
          className={styles.mapFrame}
          role="region"
          aria-label={t.mapLabel}
          data-layout-ignore
        />
        <a
          className={styles.mapCredit}
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          {t.mapCredit}
        </a>
      </div>
    </div>
  );
}
