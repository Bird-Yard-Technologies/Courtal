import Image from "next/image";

import { DRAWINGS } from "./drawings";
import { CITY_MAPS, cityAt, toPixels, type Point } from "./map-centre";
import styles from "./place-map.module.css";

/** Whether we have a map around this point: only in the seed's cities. */
export function hasPlaceMap(point: Point | null | undefined): point is Point {
  return !!point && cityAt(point) !== null;
}

/**
 * A small map with a pin in the middle (COURTAL-331), cut from our own drawing of the city, so nothing is asked
 * of anyone else. A picture: it does not move or zoom. The screen that shows it credits OpenStreetMap.
 */
export function PlaceMap({ point, label }: { point: Point; label: string }) {
  const cityId = cityAt(point);
  if (!cityId) return null;
  const map = CITY_MAPS[cityId];
  const { x, y } = toPixels(point, map.zoom);
  return (
    <div className={styles.map} role="img" aria-label={label}>
      <Image
        className={styles.drawing}
        src={DRAWINGS[cityId].light}
        alt=""
        unoptimized
        width={Math.round(map.width)}
        height={Math.round(map.height)}
        style={{
          left: `calc(50% - ${Math.round(x - map.x)}px)`,
          top: `calc(50% - ${Math.round(y - map.y)}px)`,
        }}
      />
      <svg className={styles.pin} width="34" height="40" viewBox="0 0 34 40" aria-hidden="true">
        <path d="M17 39S32 26.5 32 16A15 15 0 0 0 2 16c0 10.5 15 23 15 23z" className={styles.pinShape} />
        <circle cx="17" cy="16" r="5.5" className={styles.pinDot} />
      </svg>
    </div>
  );
}
