import Image from "next/image";

import clujDark from "./images/cluj-dark.svg";
import clujLight from "./images/cluj-light.svg";
import styles from "./shell.module.css";

/**
 * The stylised Cluj-Napoca map from kit/assets/images: the light one behind the top of Home, the dark one
 * behind Welcome. It is decoration, so screen readers skip it.
 */
export function MapBackground({ tone }: { tone: "light" | "dark" }) {
  return (
    <div className={tone === "light" ? styles.lightMap : styles.darkMap} aria-hidden="true">
      <Image src={tone === "light" ? clujLight : clujDark} alt="" unoptimized preload />
    </div>
  );
}
