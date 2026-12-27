import { readFileSync } from "node:fs";
import path from "node:path";

import type { Page } from "@playwright/test";

/*
 * A stand-in for OpenFreeMap's tiles, which the map behind Welcome and Home draws outside our cities
 * (COURTAL-260): no test reaches OpenFreeMap. Every tile is the same one, of the hills north of Sibiu at zoom 12
 * (data © OpenStreetMap contributors, layout © OpenMapTiles).
 */

const TILE = readFileSync(path.join(__dirname, "tiles", "openfreemap-12-2322-1459.pbf"));
const CORS = { "access-control-allow-origin": "*" };

export async function standInForOpenFreeMap(page: Page) {
  await page.route("https://tiles.openfreemap.org/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/planet") {
      return route.fulfill({
        headers: CORS,
        json: { tiles: ["https://tiles.openfreemap.org/planet/e2e/{z}/{x}/{y}.pbf"] },
      });
    }
    return route.fulfill({ headers: CORS, contentType: "application/vnd.mapbox-vector-tile", body: TILE });
  });
}
