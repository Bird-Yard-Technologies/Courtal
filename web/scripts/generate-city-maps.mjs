// Draws the map behind Welcome and Home for each city in the seed, from OpenStreetMap (COURTAL-259).
//
// For each city: the streets, rivers, lakes, parks and woods within 8 km of its centre (6 km in Bucharest), from
// the Overpass API,
// drawn as the web's maps draw them (Web Mercator, at zoom 14: about 6.5 m to a pixel in Romania), with no
// names and no pins. Two drawings per city, one dark for Welcome and one light for Home, go to
// src/components/shell/maps/, and where each one lies to src/components/shell/city-maps.json, so the page can
// centre it on the player. The data is © OpenStreetMap contributors (ODbL): the pages credit it.
//
//   node scripts/generate-city-maps.mjs              # every city
//   node scripts/generate-city-maps.mjs cluj --cache ../.osm-cache
//
// --cache keeps Overpass's answers in a folder, so drawing again does not ask Overpass again.
import fs from "node:fs";
import path from "node:path";

const CENTRES = {
  cluj: [46.7712, 23.6236],
  buc: [44.4268, 26.1025],
  bv: [45.6427, 25.5887],
  tm: [45.7489, 21.2087],
  iasi: [47.1585, 27.6014],
  bm: [47.6567, 23.585],
};
const ZOOM = 14;
/** How far from the centre each drawing reaches: enough to cover a large screen around the player. */
const RADIUS_KM = 8;
/** Bucharest's streets are so dense that 8 km would weigh three times another city. */
const RADIUS_KM_FOR = { buc: 6 };
const OUT = path.join("src", "components", "shell", "maps");
const MANIFEST = path.join("src", "components", "shell", "city-maps.json");

const args = process.argv.slice(2);
const cacheAt = args.includes("--cache") ? args[args.indexOf("--cache") + 1] : null;
const only = args.filter((arg, i) => !arg.startsWith("--") && args[i - 1] !== "--cache");
const cities = only.length ? only : Object.keys(CENTRES);

/** A point in pixels at ZOOM, as the web's map tiles place it. */
function project(lat, lng) {
  const scale = 256 * 2 ** ZOOM;
  const sin = Math.sin((lat * Math.PI) / 180);
  return [((lng + 180) / 360) * scale, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale];
}

const ROADS =
  "motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|" +
  "motorway_link|trunk_link|primary_link|secondary_link|tertiary_link";

function query([s, w, n, e]) {
  const box = `${s},${w},${n},${e}`;
  return `[out:json][timeout:240];(
    way["highway"~"^(${ROADS})$"](${box});
    way["railway"="rail"](${box});
    way["waterway"~"^(river|canal|stream)$"](${box});
    way["natural"="water"](${box}); relation["natural"="water"](${box});
    way["leisure"~"^(park|garden|pitch|recreation_ground)$"](${box});
    way["landuse"~"^(forest|grass|meadow|recreation_ground|cemetery)$"](${box});
    relation["landuse"="forest"](${box});
    way["natural"="wood"](${box}); relation["natural"="wood"](${box});
  );out geom;`;
}

async function overpass(id, box) {
  const cached = cacheAt && path.join(cacheAt, `${id}.json`);
  if (cached && fs.existsSync(cached)) return JSON.parse(fs.readFileSync(cached, "utf8"));
  const response = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "courtal-map-generator" },
    body: new URLSearchParams({ data: query(box) }),
  });
  if (!response.ok) throw new Error(`Overpass answered ${response.status} for ${id}`);
  const data = await response.json();
  if (cached) {
    fs.mkdirSync(cacheAt, { recursive: true });
    fs.writeFileSync(cached, JSON.stringify(data));
  }
  return data;
}

/** Douglas-Peucker: drops the points closer than `tolerance` pixels to the line. */
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a];
    const [bx, by] = points[b];
    const length = Math.hypot(bx - ax, by - ay);
    let far = -1;
    let farthest = tolerance;
    for (let i = a + 1; i < b; i++) {
      // A closed ring starts and ends on the same point: then the distance is to that point.
      const distance = length
        ? Math.abs((by - ay) * points[i][0] - (bx - ax) * points[i][1] + bx * ay - by * ax) / length
        : Math.hypot(points[i][0] - ax, points[i][1] - ay);
      if (distance > farthest) {
        farthest = distance;
        far = i;
      }
    }
    if (far >= 0) {
      keep[far] = 1;
      stack.push([a, far], [far, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Joins a relation's ways into closed rings by their ends. */
function rings(ways) {
  const open = ways.map((way) => [...way]);
  const done = [];
  while (open.length) {
    let ring = open.shift();
    let grown = true;
    while (grown && !same(ring[0], ring.at(-1))) {
      grown = false;
      for (let i = 0; i < open.length; i++) {
        const way = open[i];
        if (same(ring.at(-1), way[0])) ring = ring.concat(way.slice(1));
        else if (same(ring.at(-1), way.at(-1))) ring = ring.concat(way.slice(0, -1).reverse());
        else continue;
        open.splice(i, 1);
        grown = true;
        break;
      }
    }
    done.push(ring);
  }
  return done;
}
const same = (a, b) => a.lat === b.lat && a.lon === b.lon;
const spread = (points, axis) =>
  Math.max(...points.map((point) => point[axis])) - Math.min(...points.map((point) => point[axis]));

/** A compact SVG path: absolute first point, then whole-pixel steps. */
function pathOf(points, closed) {
  let d = "";
  let [px, py] = [Math.round(points[0][0]), Math.round(points[0][1])];
  d += `M${px} ${py}`;
  let steps = "";
  for (const [x, y] of points.slice(1)) {
    const [rx, ry] = [Math.round(x), Math.round(y)];
    if (rx === px && ry === py) continue;
    steps += ` ${rx - px} ${ry - py}`;
    [px, py] = [rx, ry];
  }
  if (!steps) return "";
  return `${d}l${steps.trimStart()}${closed ? "z" : ""}`.replace(/ -/g, "-");
}

const KIND = (tags) => {
  if (tags.natural === "water" || tags.waterway === "riverbank") return "water";
  if (tags.waterway) return "river";
  if (tags.railway) return "rail";
  if (tags.highway) {
    if (/^(motorway|trunk|primary)/.test(tags.highway)) return "major";
    if (/^(secondary|tertiary)/.test(tags.highway)) return "middle";
    return "minor";
  }
  if (tags.landuse === "forest" || tags.natural === "wood") return "wood";
  return "park";
};

const STYLES = {
  light: {
    land: "#eceee9",
    wood: "fill:#d3e7cc",
    park: "fill:#dbefd4",
    water: "fill:#c3dde7",
    river: "fill:none;stroke:#c3dde7;stroke-width:3",
    rail: "fill:none;stroke:#d4d8d2;stroke-width:1.5",
    minor: "fill:none;stroke:#ffffff;stroke-width:2",
    middle: "fill:none;stroke:#ffffff;stroke-width:3.5",
    major: "fill:none;stroke:#ffffff;stroke-width:5",
  },
  dark: {
    land: "#0f2e2a",
    wood: "fill:#123832",
    park: "fill:#13392f",
    water: "fill:#0b2522",
    river: "fill:none;stroke:#0b2522;stroke-width:3",
    rail: "fill:none;stroke:#1a423b;stroke-width:1.5",
    minor: "fill:none;stroke:#1b4740;stroke-width:2",
    middle: "fill:none;stroke:#235a51;stroke-width:3.5",
    major: "fill:none;stroke:#2b6b60;stroke-width:5",
  },
};
const ORDER = ["wood", "park", "water", "river", "rail", "minor", "middle", "major"];

const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, "utf8")) : {};
fs.mkdirSync(OUT, { recursive: true });

for (const id of cities) {
  const [lat, lng] = CENTRES[id];
  const radius = RADIUS_KM_FOR[id] ?? RADIUS_KM;
  const dLat = radius / 111.32;
  const dLng = radius / (111.32 * Math.cos((lat * Math.PI) / 180));
  const box = [lat - dLat, lng - dLng, lat + dLat, lng + dLng];
  const data = await overpass(id, box);
  const [x0, y0] = project(box[2], box[1]);
  const [x1, y1] = project(box[0], box[3]);
  const width = Math.round(x1 - x0);
  const height = Math.round(y1 - y0);
  const toPixels = (node) => {
    const [x, y] = project(node.lat, node.lon);
    return [x - x0, y - y0];
  };

  const paths = Object.fromEntries(ORDER.map((kind) => [kind, []]));
  for (const element of data.elements) {
    const tags = element.tags ?? {};
    const kind = KIND(tags);
    const area = ["water", "wood", "park"].includes(kind);
    const lines =
      element.type === "way"
        ? [element.geometry]
        : rings((element.members ?? []).filter((member) => member.geometry).map((member) => member.geometry));
    for (const line of lines) {
      if (!line || line.length < 2) continue;
      const points = line.map(toPixels);
      // An area smaller than a few pixels across shows nothing at this size.
      if (area && Math.max(spread(points, 0), spread(points, 1)) < 8) continue;
      // Areas can be rougher than streets: their edges sit under nothing.
      const d = pathOf(simplify(points, area ? 1.5 : 0.75), area);
      if (d) paths[kind].push(d);
    }
  }

  for (const tone of ["light", "dark"]) {
    const style = STYLES[tone];
    const layers = ORDER.filter((kind) => paths[kind].length)
      .map(
        (kind) =>
          `<path style="${style[kind]}" fill-rule="evenodd" stroke-linecap="round" stroke-linejoin="round" d="${paths[kind].join("")}"/>`,
      )
      .join("");
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">` +
      `<!-- © OpenStreetMap contributors, ODbL. Drawn by web/scripts/generate-city-maps.mjs. -->` +
      `<rect width="${width}" height="${height}" fill="${style.land}"/>${layers}</svg>`;
    fs.writeFileSync(path.join(OUT, `${id}-${tone}.svg`), svg);
  }
  manifest[id] = { zoom: ZOOM, x: Math.round(x0), y: Math.round(y0), width, height };
  const kb = Math.round(fs.statSync(path.join(OUT, `${id}-light.svg`)).size / 1024);
  console.log(`${id}: ${width} x ${height} px, ${data.elements.length} elements, ${kb} KiB a drawing`);
}

fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
