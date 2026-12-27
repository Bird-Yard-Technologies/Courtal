"use client";

import Image, { type StaticImageData } from "next/image";
import { useEffect, useRef, useState } from "react";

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
import { setMapSource } from "./map-source";
import type { Tone } from "./map-tiles";
import styles from "./shell.module.css";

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
 * bottom), centred on the player wherever they are (COURTAL-259, COURTAL-260, see map-centre.ts). It shows
 * OpenStreetMap's streets, water and green, with no names or pins: our own drawing in the seed's cities, served by
 * Courtal, and the same map drawn from OpenFreeMap's tiles anywhere else.
 *
 * - **Decoration.** It takes no taps or keyboard focus, and screen readers skip it. The pages credit the map
 *   in their own text (map-source.ts).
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
      account={
        me.status === "ready"
          ? { location: me.me.location ?? null, town: me.me.place?.centre ?? null, cityId: me.me.cityId }
          : null
      }
    />
  );
}

type Screen = { width: number; height: number };
type Shown = { cityId: string | null; point: Point; screen: Screen };

/** `account`: undefined while it loads, null without one. */
function Drawing({
  tone,
  account,
}: {
  tone: Tone;
  account: { location: Point | null; town: Point | null; cityId: string } | null | undefined;
}) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [loaded, setLoaded] = useState(false);
  const ready = account !== undefined;
  const location = account?.location;
  const town = account?.town;
  const cityId = account?.cityId ?? null;

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const screen = () => ({ width: window.innerWidth, height: window.innerHeight });
    const start = async () => {
      const device = await allowedDeviceLocation();
      if (cancelled) return;
      setShown({ ...mapChoice({ device, account: location, town, cityId }), screen: screen() });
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
  }, [ready, location, town, cityId]);

  const place = shown?.cityId ? placement(CITY_MAPS[shown.cityId], shown.point, shown.screen) : null;
  useEffect(() => {
    if (shown?.cityId && loaded) setMapSource("drawing");
  }, [shown?.cityId, loaded]);
  useEffect(() => () => setMapSource(null), []);
  return (
    <div className={tone === "light" ? styles.lightMap : styles.darkMap} aria-hidden="true" inert>
      {shown?.cityId && place ? (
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
      ) : shown ? (
        <Tiles tone={tone} point={shown.point} screen={shown.screen} />
      ) : null}
    </div>
  );
}

/** The map drawn from tiles, where we have no drawing of our own. Nothing shows if they cannot be loaded. */
function Tiles({ tone, point, screen }: { tone: Tone; point: Point; screen: Screen }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [painted, setPainted] = useState<Screen | null>(null);
  const { lat, lng } = point;
  const { width, height } = screen;

  useEffect(() => {
    let cancelled = false;
    // After a resize, once the window has settled.
    const timer = window.setTimeout(
      () => {
        // Its code comes only here: in our cities, where most players are, nobody needs it.
        const load = async () => {
          const { loadTiles, paintTiles } = await import("./map-tiles");
          return { map: await loadTiles({ lat, lng }, { width, height }), paintTiles };
        };
        load().then(
          ({ map, paintTiles }) => {
            if (cancelled || !canvas.current) return;
            paintTiles(canvas.current, map, tone, Math.min(2, window.devicePixelRatio || 1));
            setPainted({ width, height });
            setMapSource("tiles");
          },
          () => undefined,
        );
      },
      painted ? 200 : 0,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // `painted` only says whether to wait, so a new painting does not start another.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tone, lat, lng, width, height]);

  return (
    <canvas
      ref={canvas}
      className={styles.mapImage}
      style={{ left: 0, top: 0, width: painted?.width ?? width, height: painted?.height ?? height }}
      data-source="tiles"
      data-loaded={painted ? true : undefined}
    />
  );
}
