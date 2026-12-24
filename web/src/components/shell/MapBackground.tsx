"use client";

import Image, { type StaticImageData } from "next/image";
import { useEffect, useState } from "react";

import { useMe } from "@/lib/me";

import { allowedDeviceLocation, CITY_MAPS, mapChoice, placement, type Point } from "./map-centre";
import bm from "./maps/bm-light.svg";
import bmDark from "./maps/bm-dark.svg";
import buc from "./maps/buc-light.svg";
import bucDark from "./maps/buc-dark.svg";
import bv from "./maps/bv-light.svg";
import bvDark from "./maps/bv-dark.svg";
import cluj from "./maps/cluj-light.svg";
import clujDark from "./maps/cluj-dark.svg";
import iasi from "./maps/iasi-light.svg";
import iasiDark from "./maps/iasi-dark.svg";
import tm from "./maps/tm-light.svg";
import tmDark from "./maps/tm-dark.svg";
import styles from "./shell.module.css";

type Tone = "light" | "dark";

const DRAWINGS: Record<string, Record<Tone, StaticImageData>> = {
  cluj: { light: cluj, dark: clujDark },
  buc: { light: buc, dark: bucDark },
  bv: { light: bv, dark: bvDark },
  tm: { light: tm, dark: tmDark },
  iasi: { light: iasi, dark: iasiDark },
  bm: { light: bm, dark: bmDark },
};

/**
 * The map behind the whole of Welcome (dark, under Abyss) and Home (light, under Paper that is solid at the
 * bottom), centred on the player (COURTAL-259, see map-centre.ts). It is our own drawing of OpenStreetMap's
 * streets, water and green, with no names or pins, served by Courtal: nothing is asked of anyone else.
 *
 * - **Decoration.** It takes no taps or keyboard focus, and screen readers skip it. The pages credit
 *   OpenStreetMap in their own text.
 * - **After the page.** It is placed once the page has loaded and is idle, and fades in.
 */
export function MapBackground({ tone }: { tone: Tone }) {
  // Home has an account, so its city and kept location; Welcome has neither.
  return tone === "light" ? <AccountMap /> : <Drawing tone="dark" account={null} />;
}

function AccountMap() {
  const me = useMe();
  if (me.status === "loading") return <Drawing tone="light" account={undefined} />;
  return (
    <Drawing
      tone="light"
      account={me.status === "ready" ? { location: me.me.location ?? null, cityId: me.me.cityId } : null}
    />
  );
}

type Shown = { cityId: string; point: Point; screen: { width: number; height: number } };

/** `account`: undefined while it loads, null without one. */
function Drawing({
  tone,
  account,
}: {
  tone: Tone;
  account: { location: Point | null; cityId: string } | null | undefined;
}) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [loaded, setLoaded] = useState(false);
  const ready = account !== undefined;
  const location = account?.location;
  const cityId = account?.cityId ?? null;

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const screen = () => ({ width: window.innerWidth, height: window.innerHeight });
    const start = async () => {
      const device = await allowedDeviceLocation();
      if (cancelled) return;
      setShown({ ...mapChoice({ device, account: location, cityId }), screen: screen() });
    };
    // Once the page has loaded and is idle, so the page never waits for the drawing.
    const idle = typeof window.requestIdleCallback === "function";
    let handle: number | undefined;
    const later = () => {
      handle = idle
        ? window.requestIdleCallback(() => void start(), { timeout: 2000 })
        : window.setTimeout(() => void start(), 300);
    };
    if (document.readyState === "complete") later();
    else window.addEventListener("load", later, { once: true });
    const resize = () => setShown((now) => (now ? { ...now, screen: screen() } : now));
    window.addEventListener("resize", resize);
    return () => {
      cancelled = true;
      window.removeEventListener("load", later);
      window.removeEventListener("resize", resize);
      if (handle === undefined) return;
      if (idle) window.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
    };
  }, [ready, location, cityId]);

  const place = shown ? placement(CITY_MAPS[shown.cityId], shown.point, shown.screen) : null;
  return (
    <div className={tone === "light" ? styles.lightMap : styles.darkMap} aria-hidden="true" inert>
      {shown && place ? (
        <Image
          className={styles.mapImage}
          src={DRAWINGS[shown.cityId][tone]}
          alt=""
          unoptimized
          width={place.width}
          height={place.height}
          style={{ left: place.left, top: place.top }}
          data-city={shown.cityId}
          data-loaded={loaded || undefined}
          onLoad={() => setLoaded(true)}
        />
      ) : null}
    </div>
  );
}
