"use client";

import { useEffect, useState } from "react";

import { useLanguage } from "@/i18n/client";
import { useMe } from "@/lib/me";

import { allowedDeviceLocation, embedUrl, mapCentre, type Point } from "./map-centre";
import styles from "./shell.module.css";

/** The Maps key, public by nature (see features/organise/google-maps.ts). Empty when it is not set. */
const KEY = (process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ?? "").trim();

type Tone = "light" | "dark";

/**
 * Google's map behind Welcome (dark: the satellite view under Abyss) and the top of Home (light: the road
 * map), centred on the player (COURTAL-259, see map-centre.ts). It comes from the Maps Embed API, which is
 * free and is not counted against the Organise map's loads.
 *
 * - **Decoration.** It takes no taps or keyboard focus, and screen readers skip it.
 * - **Google's credit stays.** Nothing covers the map's bottom edge, where Google puts its logo and terms.
 * - **After the page.** It is asked for once the page has loaded and is idle, and fades in when it is there.
 * - **Off without a key.** The plain background shows, and Google is never contacted.
 */
export function MapBackground({ tone }: { tone: Tone }) {
  // Home has an account, so its city and kept location; Welcome has neither.
  return tone === "light" ? <AccountMap /> : <EmbeddedMap tone="dark" account={null} />;
}

function AccountMap() {
  const me = useMe();
  if (me.status === "loading") return <EmbeddedMap tone="light" account={undefined} />;
  return (
    <EmbeddedMap
      tone="light"
      account={me.status === "ready" ? { location: me.me.location ?? null, cityId: me.me.cityId } : null}
    />
  );
}

/** `account`: undefined while it loads, null without one. */
function EmbeddedMap({
  tone,
  account,
}: {
  tone: Tone;
  account: { location: Point | null; cityId: string } | null | undefined;
}) {
  const language = useLanguage();
  const [src, setSrc] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const ready = account !== undefined;
  const location = account?.location;
  const cityId = account?.cityId ?? null;

  useEffect(() => {
    if (!KEY || !ready) return;
    let cancelled = false;
    const start = async () => {
      const device = await allowedDeviceLocation();
      if (cancelled) return;
      const { centre, zoom } = mapCentre({ device, account: location, cityId });
      setSrc(
        embedUrl({
          key: KEY,
          centre,
          zoom,
          mapType: tone === "dark" ? "satellite" : "roadmap",
          language,
        }),
      );
    };
    // Once the page has loaded and is idle, so the page never waits for Google: a frame added earlier
    // would hold back the page's load event until Google's map had loaded too.
    const idle = typeof window.requestIdleCallback === "function";
    let handle: number | undefined;
    const later = () => {
      handle = idle
        ? window.requestIdleCallback(() => void start(), { timeout: 2000 })
        : window.setTimeout(() => void start(), 300);
    };
    if (document.readyState === "complete") later();
    else window.addEventListener("load", later, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener("load", later);
      if (handle === undefined) return;
      if (idle) window.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
    };
  }, [ready, location, cityId, tone, language]);

  return (
    <div className={tone === "light" ? styles.lightMap : styles.darkMap} aria-hidden="true" inert>
      {src ? (
        <iframe
          className={styles.mapFrame}
          src={src}
          title="Google Maps"
          tabIndex={-1}
          referrerPolicy="strict-origin-when-cross-origin"
          data-loaded={loaded || undefined}
          onLoad={() => setLoaded(true)}
        />
      ) : null}
    </div>
  );
}
