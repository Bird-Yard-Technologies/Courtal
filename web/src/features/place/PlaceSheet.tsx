"use client";

import { showToast } from "@/components/chrome";
import { closeSheet, parseEntry, Sheet, useSheetStack } from "@/components/sheet";
import { format } from "@/i18n";
import { useMessages } from "@/i18n/client";

import { PLACE_SHEET } from "./place";
import { PlaceSearch } from "./PlaceSearch";
import styles from "./place.module.css";

/**
 * "Your place" (decision D5, COURTAL-140): where the player plays, which decides the city of Home, the
 * Games tab, Courts and new requests and games. It replaces the prototype's list of six cities. It opens
 * once after sign-up, and from the city on Home and on Profile.
 */
export function PlaceSheet() {
  const messages = useMessages();
  const t = messages.place;
  // Open while it is in the stack: the search starts empty each time it opens.
  const open = useSheetStack().some((entry) => parseEntry(entry).name === PLACE_SHEET);

  return (
    <Sheet name={PLACE_SHEET} title={t.title} closeLabel={messages.sheet.close} height={80} desktop="dialog">
      <p className={styles.intro}>{t.intro}</p>
      {open ? (
        <PlaceSearch
          mode="mine"
          onPicked={(place) => {
            showToast(format(t.saved, { name: place.name }));
            closeSheet();
          }}
        />
      ) : null}
    </Sheet>
  );
}
