"use client";

import { useState } from "react";

import styles from "./avatar.module.css";

/**
 * A person's photo over their initial (COURTAL-206). The initial is drawn under it, so it shows while the
 * photo loads, when there is none, and when it does not load: the API answers 404 for a photo that was
 * replaced or that you may no longer see (decision D29, Q3).
 *
 * A plain image on purpose: the address needs the person's own session, so Next's image server must neither
 * fetch it nor keep a copy.
 */
export function Photo({ address }: { address: string | null | undefined }) {
  const [broken, setBroken] = useState<string>();
  if (!address || broken === address) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={address}
      className={styles.photo}
      src={address}
      alt=""
      draggable={false}
      onError={() => setBroken(address)}
    />
  );
}
