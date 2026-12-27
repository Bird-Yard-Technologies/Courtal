"use client";

import { useMessages } from "@/i18n/client";

import { useMapSource } from "./map-source";
import styles from "./shell.module.css";

/**
 * The credit for the map behind the page (COURTAL-259, COURTAL-260), on every screen that shows it:
 * OpenStreetMap's for our own drawings, and also OpenMapTiles' and OpenFreeMap's when the map is drawn from
 * their tiles, as their licences ask.
 *
 * @param className for a screen with its own look for it. Without it, the light screens' look.
 */
export function MapCredit({ className = styles.mapCredit }: { className?: string }) {
  const t = useMessages().home;
  const source = useMapSource();
  return (
    <a className={className} href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
      {source === "tiles" ? t.mapCreditTiles : t.mapCredit}
    </a>
  );
}
