/**
 * Courtal's service worker (COURTAL-80), as the script the browser runs. It shows the push messages the
 * backend sends and, on a tap, opens the game or the chat the message is about. It caches nothing and has
 * no `fetch` handler: the website works the same without it.
 *
 * Every push carries a PushMessage as JSON (api/openapi.yaml): `text` to show, `tag` so an update of a
 * grouped notification replaces the earlier one, `type`, `gameId`, `groupId` and `url`.
 *
 * It is text, not a file in `public/`: a service worker must come from the top of the site and cannot be
 * part of a page's script, and the production image only has the build. The route `src/app/sw.js/route.ts`
 * serves it, with the addresses of the icons the build made. `service-worker.test.ts` runs it against a
 * stand-in for the browser.
 */
export function serviceWorkerSource(icons: { icon: string; badge: string }): string {
  // String.raw keeps the script's backslashes as they are written.
  return String.raw`/* Courtal's service worker: shows push notifications and opens what they are about. */

/** The pages that have the game and chat sheets: Home, Courts, Games and Profile, in either language. */
const APP_PAGE = /^(\/(en|ro))?(\/(courts|games|profile))?\/?$/;

/** What an open page hears, to open a sheet without loading again (PushLinks.tsx). */
const OPEN_SHEET = "courtal:open-sheet";

/**
 * The sheet a message is about: the chat for a chat message, otherwise the game, my court booking, or the group for the group
 * types. None without either.
 */
function sheetFor(message) {
  if (typeof message.gameId === "string" && message.gameId) {
    return (message.type === "chat_message" ? "chat:" : "game:") + message.gameId;
  }
  if (typeof message.courtBookingId === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(message.courtBookingId)) {
    return "booking:" + message.courtBookingId;
  }
  if (typeof message.courtSheet === "string" && /^[a-z0-9-]+:[a-z0-9_-]+:[0-9]+:[0-9]+$/.test(message.courtSheet)) {
    return "court:" + message.courtSheet;
  }
  if (typeof message.groupId === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(message.groupId)) {
    return "group:" + message.groupId;
  }
  return null;
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let message;
  try {
    message = event.data.json();
  } catch {
    return;
  }
  if (!message || typeof message.text !== "string" || !message.text) return;
  event.waitUntil(
    self.registration.showNotification("Courtal", {
      body: message.text,
      tag: typeof message.tag === "string" ? message.tag : undefined,
      icon: ${JSON.stringify(icons.icon)},
      badge: ${JSON.stringify(icons.badge)},
      data: { sheet: sheetFor(message), url: typeof message.url === "string" ? message.url : null },
    }),
  );
});

/** Opens what a notification is about: in a Courtal page that is already open, or else in a new one. */
async function open(data) {
  const sheet = data && typeof data.sheet === "string" ? data.sheet : null;
  if (sheet) {
    const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const page = pages.find((client) => {
      const url = new URL(client.url);
      return url.origin === self.location.origin && APP_PAGE.test(url.pathname);
    });
    if (page) {
      try {
        const focused = await page.focus();
        (focused || page).postMessage({ type: OPEN_SHEET, sheet });
        return;
      } catch {
        // The browser would not bring that page forward: open a new one instead.
      }
    }
    // Home, in the person's language: the website sends "/" there and keeps the sheet.
    await self.clients.openWindow("/?sheet=" + sheet);
    return;
  }
  // Without a game, the address the backend gave, when it is a web address; otherwise Home.
  const url = data && typeof data.url === "string" && /^https?:\/\//.test(data.url) ? data.url : "/";
  await self.clients.openWindow(url);
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(open(event.notification.data));
});
`;
}
