import badge from "@/features/notifications/icons/badge-96.png";
import icon from "@/features/notifications/icons/icon-192.png";
import { serviceWorkerSource } from "@/features/notifications/service-worker";

/**
 * The service worker's script at `/sw.js` (COURTAL-80). It has to be served from the top of the site to
 * cover every page. Browsers check it for changes by themselves, at most a day apart, whatever the cache says.
 */
export function GET() {
  return new Response(serviceWorkerSource({ icon: icon.src, badge: badge.src }), {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}
