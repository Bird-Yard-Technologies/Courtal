/*
 * The map behind Welcome and Home where we have no drawing of our own (COURTAL-260): the same clean map, drawn in
 * the browser from OpenFreeMap's vector tiles of OpenStreetMap's data, in our drawings' colours (map-style.json),
 * with no names and no pins.
 *
 * - **Free and open.** OpenFreeMap asks for no key, keeps no cookies and allows its maps on any website. The
 *   tiles' data is © OpenStreetMap contributors and their layout © OpenMapTiles: the pages credit both.
 * - **Little to fetch.** A tile at zoom 12 still holds the small streets, so it is drawn four times larger, at our
 *   drawings' scale: a phone needs one to four tiles, a large screen up to twelve.
 * - **Only the screen.** The tiles fetched are those under the screen, so OpenFreeMap learns only which squares of
 *   about 6 km the map shows.
 */

import { VectorTile, type VectorTileFeature } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";

import { type Point, toPixels } from "./map-centre";
import MAP_STYLE from "./map-style.json";

/** OpenFreeMap's description of its tiles, which names their current address. */
export const TILES = "https://tiles.openfreemap.org/planet";
/** The tiles' zoom, and our drawings' zoom, at which they are drawn. */
export const TILE_ZOOM = 12;
export const DRAW_ZOOM = 14;
/** One tile's side on the screen, in CSS pixels. */
export const TILE_PX = 256 * 2 ** (DRAW_ZOOM - TILE_ZOOM);

export type Tone = "light" | "dark";
export type Kind = "wood" | "park" | "water" | "river" | "rail" | "minor" | "middle" | "major";

const ORDER = MAP_STYLE.order as Kind[];
const AREAS: ReadonlySet<Kind> = new Set(["wood", "park", "water"]);

/**
 * What a tile's feature is on our map, as our drawings sort OpenStreetMap's data (scripts/generate-city-maps.mjs),
 * or null for what they leave out: names, pins, buildings, paths, farmland.
 */
export function kindOf(layer: string, properties: Record<string, unknown>): Kind | null {
  const kind = properties.class;
  switch (layer) {
    case "water":
      return kind === "swimming_pool" ? null : "water";
    case "waterway":
      return kind === "river" || kind === "canal" || kind === "stream" ? "river" : null;
    case "landcover":
      return kind === "wood" ? "wood" : kind === "grass" ? "park" : null;
    case "landuse":
      return kind === "cemetery" || kind === "pitch" ? "park" : null;
    case "transportation":
      if (kind === "motorway" || kind === "trunk" || kind === "primary") return "major";
      if (kind === "secondary" || kind === "tertiary") return "middle";
      if (kind === "minor") return "minor";
      return kind === "rail" && properties.subclass === "rail" ? "rail" : null;
    default:
      return null;
  }
}

type TileAt = { x: number; y: number };

/** The tiles under a screen centred on the point, and where the screen's top left corner is, at DRAW_ZOOM. */
export function tilesFor(
  point: Point,
  screen: { width: number; height: number },
): { origin: { x: number; y: number }; tiles: TileAt[] } {
  const centre = toPixels(point, DRAW_ZOOM);
  const origin = { x: Math.round(centre.x - screen.width / 2), y: Math.round(centre.y - screen.height / 2) };
  const last = 2 ** TILE_ZOOM - 1;
  const range = (start: number, size: number) => {
    const first = Math.max(0, Math.floor(start / TILE_PX));
    const end = Math.min(last, Math.floor((start + size - 1) / TILE_PX));
    return Array.from({ length: Math.max(0, end - first + 1) }, (_, i) => first + i);
  };
  const tiles = range(origin.y, screen.height).flatMap((y) =>
    range(origin.x, screen.width).map((x) => ({ x, y })),
  );
  return { origin, tiles };
}

let address: Promise<string> | null = null;
const tiles = new Map<string, Promise<VectorTile>>();

/** The current address of the tiles, as OpenFreeMap names it; asked once. */
function tileAddress(): Promise<string> {
  address ??= fetch(TILES)
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`${response.status}`))))
    .then((description: { tiles?: string[] }) => {
      const template = description.tiles?.[0];
      return template ?? Promise.reject(new Error("No tile address"));
    })
    .catch((error: unknown) => {
      address = null;
      throw error;
    });
  return address;
}

function tile(template: string, { x, y }: TileAt): Promise<VectorTile> {
  const url = template.replace("{z}", `${TILE_ZOOM}`).replace("{x}", `${x}`).replace("{y}", `${y}`);
  let loading = tiles.get(url);
  if (!loading) {
    loading = fetch(url)
      .then((response) =>
        response.ok ? response.arrayBuffer() : Promise.reject(new Error(`${response.status}`)),
      )
      .then((data) => new VectorTile(new PbfReader(new Uint8Array(data))))
      .catch((error: unknown) => {
        tiles.delete(url);
        throw error;
      });
    tiles.set(url, loading);
  }
  return loading;
}

export type TileMap = {
  origin: { x: number; y: number };
  screen: { width: number; height: number };
  tiles: (TileAt & { tile: VectorTile })[];
};

/** Fetches the tiles under a screen centred on the point. */
export async function loadTiles(point: Point, screen: { width: number; height: number }): Promise<TileMap> {
  const { origin, tiles: under } = tilesFor(point, screen);
  const template = await tileAddress();
  const loaded = await Promise.all(under.map(async (at) => ({ ...at, tile: await tile(template, at) })));
  return { origin, screen, tiles: loaded };
}

/** Draws the tiles on the canvas, filling it, at `ratio` device pixels to a CSS pixel. */
export function paintTiles(canvas: HTMLCanvasElement, map: TileMap, tone: Tone, ratio: number) {
  const { width, height } = map.screen;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const context = canvas.getContext("2d");
  if (!context) return;
  const style = MAP_STYLE[tone];
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.fillStyle = style.land;
  context.fillRect(0, 0, width, height);
  context.lineCap = "round";
  context.lineJoin = "round";

  // Each kind across every tile, in our drawings' order, so streets lie over parks and water everywhere.
  const byKind = new Map<Kind, { feature: VectorTileFeature; dx: number; dy: number; scale: number }[]>();
  for (const { x, y, tile } of map.tiles) {
    for (const [name, layer] of Object.entries(tile.layers)) {
      const scale = TILE_PX / layer.extent;
      for (let i = 0; i < layer.length; i++) {
        const feature = layer.feature(i);
        const kind = kindOf(name, feature.properties);
        // Areas are polygons and the rest are lines; a bridge's outline is neither of ours.
        if (!kind || feature.type !== (AREAS.has(kind) ? 3 : 2)) continue;
        const list = byKind.get(kind) ?? [];
        list.push({ feature, dx: x * TILE_PX - map.origin.x, dy: y * TILE_PX - map.origin.y, scale });
        byKind.set(kind, list);
      }
    }
  }
  for (const kind of ORDER) {
    const features = byKind.get(kind);
    if (!features) continue;
    const area = AREAS.has(kind);
    context.beginPath();
    for (const { feature, dx, dy, scale } of features) {
      for (const ring of feature.loadGeometry()) {
        ring.forEach((point, i) => {
          const at = [dx + point.x * scale, dy + point.y * scale] as const;
          if (i === 0) context.moveTo(...at);
          else context.lineTo(...at);
        });
        if (area) context.closePath();
      }
    }
    const look = style[kind];
    if ("stroke" in look) {
      context.strokeStyle = look.stroke;
      context.lineWidth = look.width;
      context.stroke();
    } else {
      context.fillStyle = look.fill;
      // Holes wind the other way in a tile, so the default rule keeps them, and overlapping areas stay filled.
      context.fill();
    }
  }
}
