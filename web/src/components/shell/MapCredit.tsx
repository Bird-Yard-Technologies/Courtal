"use client";

import { useMessages } from "@/i18n/client";

import styles from "./shell.module.css";

/** The light map is drawn from OpenStreetMap's data (COURTAL-259), so every screen over it credits them. */
export function MapCredit() {
  return (
    <a
      className={styles.mapCredit}
      href="https://www.openstreetmap.org/copyright"
      target="_blank"
      rel="noreferrer"
    >
      {useMessages().home.mapCredit}
    </a>
  );
}
