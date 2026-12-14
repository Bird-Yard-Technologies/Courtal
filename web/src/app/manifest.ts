import type { MetadataRoute } from "next";

import icon192 from "@/features/notifications/icons/icon-192.png";
import icon512 from "@/features/notifications/icons/icon-512.png";
import maskable512 from "@/features/notifications/icons/icon-maskable-512.png";

/**
 * The web app manifest. It lets people add Courtal to their Home Screen, which on an iPhone is the only
 * way to get push notifications (COURTAL-80). The icons come from scripts/generate-icons.mjs and are
 * imported, so the build serves them.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Courtal",
    short_name: "Courtal",
    start_url: "/",
    display: "standalone",
    background_color: "#FAFAF7",
    theme_color: "#FAFAF7",
    icons: [
      { src: icon192.src, sizes: "192x192", type: "image/png" },
      { src: icon512.src, sizes: "512x512", type: "image/png" },
      { src: maskable512.src, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
