import type { Page } from "@playwright/test";

/*
 * Stands in for Google's sign-in script, so no test ever contacts Google: it draws a 40 px high button, as
 * Google does, and hands over an ID token when it is tapped. Every test gets it through e2e/fixtures.ts; a
 * page a test makes itself calls standInForGoogle().
 */

export const GOOGLE_STAND_IN = `
  window.google = { accounts: { id: {
    initialize(options) { window.__google = options; },
    renderButton(parent, options) {
      parent.textContent = "";
      const button = document.createElement("div");
      button.setAttribute("role", "button");
      button.tabIndex = 0;
      button.textContent = options.text === "signin_with" ? "Sign in with Google" : "Continue with Google";
      button.dataset.locale = options.locale;
      const width = Math.max(200, Math.min(400, options.width));
      button.style.cssText = "display:flex;align-items:center;justify-content:center;box-sizing:border-box;" +
        "height:40px;width:" + width + "px;border:1px solid #dadce0;border-radius:4px;background:#fff;" +
        "font:500 14px sans-serif;color:#3c4043";
      button.addEventListener("click", () => window.__google.callback({ credential: "e2e-google-id-token" }));
      parent.appendChild(button);
    },
  } } };
`;

export async function standInForGoogle(page: Page) {
  await page.route("https://accounts.google.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/javascript", body: GOOGLE_STAND_IN }),
  );
}

/*
 * Stands in for Google's map script (the venue map in Organise, COURTAL-130), so no test ever contacts
 * Google. It draws nothing of a map: a pin is a button named by its venue, and everything the website asks
 * of the map is kept in `window.__maps` for the tests to read. Like Google's script it asks for a font
 * from fonts.googleapis.com, which the website must stop.
 */
export const GOOGLE_MAPS_STAND_IN = `
  (() => {
    const log = (window.__maps = window.__maps || { maps: 0, calls: [], pins: [] });
    class Map {
      constructor(element, options) {
        this.element = element;
        this.zoom = options.zoom;
        this.idle = [];
        this.bounds = null;
        // For a test that drags the map: an area of the country comes on screen.
        log.move = (area) => this.show(area);
        element.dataset.fakeMap = "";
        log.maps += 1;
        log.calls.push(["new", options]);
      }
      setCenter(point) { log.calls.push(["setCenter", point]); }
      panTo(point) { log.calls.push(["panTo", point]); }
      setZoom(zoom) { this.zoom = zoom; log.calls.push(["setZoom", zoom]); }
      getZoom() { return this.zoom; }
      fitBounds(bounds) {
        log.calls.push(["fitBounds", bounds.points]);
        const lat = bounds.points.map((p) => p.lat);
        const lng = bounds.points.map((p) => p.lng);
        this.show({ south: Math.min(...lat) - 0.02, west: Math.min(...lng) - 0.02,
          north: Math.max(...lat) + 0.02, east: Math.max(...lng) + 0.02 });
      }
      /** The area on screen, then "idle", as Google's map says once it has stopped moving. */
      show(area) {
        this.bounds = area;
        setTimeout(() => this.idle.forEach((handler) => handler()), 0);
      }
      getBounds() { return this.bounds ? { toJSON: () => this.bounds } : undefined; }
      addListener(event, handler) {
        if (event === "idle") this.idle.push(handler);
        return { remove: () => { this.idle = this.idle.filter((h) => h !== handler); } };
      }
    }
    class Marker {
      constructor(options) {
        this.title = options.title;
        this.button = document.createElement("button");
        this.button.type = "button";
        this.button.textContent = options.title;
        this.button.dataset.lat = options.position.lat;
        this.button.dataset.lng = options.position.lng;
        options.map.element.appendChild(this.button);
        log.pins.push(options.title);
      }
      setMap(map) {
        if (map) return;
        this.button.remove();
        log.pins.splice(log.pins.indexOf(this.title), 1);
      }
      addListener(event, handler) { this.button.addEventListener(event, handler); }
    }
    class LatLngBounds {
      constructor() { this.points = []; }
      extend(point) { this.points.push(point); }
    }
    window.google = Object.assign(window.google || {}, { maps: { Map, Marker, LatLngBounds } });
    const font = document.createElement("link");
    font.rel = "stylesheet";
    font.href = "https://fonts.googleapis.com/css?family=Roboto:300,400,500,700";
    document.head.appendChild(font);
    window[new URL(document.currentScript.src).searchParams.get("callback")]();
  })();
`;

/**
 * What the website asked of Google: every request to a Google address other than the sign-in script.
 * `embeds`: the map behind Welcome and Home (COURTAL-259).
 */
export type GoogleRequests = { maps: string[]; fonts: string[]; embeds: string[] };

const seen = new WeakMap<Page, GoogleRequests>();

export async function standInForGoogleMaps(page: Page): Promise<GoogleRequests> {
  const requests: GoogleRequests = { maps: [], fonts: [], embeds: [] };
  seen.set(page, requests);
  // The map behind Welcome and Home: a plain page of the map's colour, so its frame loads and fades in.
  await page.route("https://www.google.com/maps/embed/**", (route) => {
    requests.embeds.push(route.request().url());
    const satellite = new URL(route.request().url()).searchParams.get("maptype") === "satellite";
    return route.fulfill({
      status: 200,
      contentType: "text/html",
      body: `<!doctype html><body style="margin:0;background:${satellite ? "#2f4a3a" : "#e8eae6"}"></body>`,
    });
  });
  await page.route("https://maps.googleapis.com/**", (route) => {
    requests.maps.push(route.request().url());
    return route.fulfill({ status: 200, contentType: "text/javascript", body: GOOGLE_MAPS_STAND_IN });
  });
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) => {
    requests.fonts.push(route.request().url());
    return route.abort();
  });
  return requests;
}

/** The Google requests of a page that got the stand-in through e2e/fixtures.ts. */
export function googleRequests(page: Page): GoogleRequests {
  const requests = seen.get(page);
  if (!requests) throw new Error("This page has no stand-in for Google's map script.");
  return requests;
}
