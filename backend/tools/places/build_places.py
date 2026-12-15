#!/usr/bin/env python3
"""
Build Courtal's list of places (decision D5, COURTAL-134) from OpenStreetMap.

Every town (municipiu, oraș) and commune (comună) of Romania becomes a place, with its county, its boundary and the
city it belongs to:
  - a commune in a city's official metropolitan area belongs to that city (metro-areas.csv, reviewed by the team);
  - every place in Ilfov belongs to Bucharest;
  - every other place is its own city.

Usage, from this folder:
    python build_places.py fetch    # download from Overpass into .cache/ (slow, retries when the server is busy)
    python build_places.py build    # write ../../src/main/resources/places/places.csv and boundaries.json.gz

Requires: shapely 2.1 or newer (pip install shapely).

The data is OpenStreetMap's, under the ODbL: show "OpenStreetMap contributors" wherever a place is drawn on a map.
"""
from __future__ import annotations

import csv
import gzip
import json
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
CACHE = HERE / ".cache"
OUT = HERE.parent.parent / "src" / "main" / "resources" / "places"
METRO = HERE / "metro-areas.csv"

OVERPASS = "https://overpass-api.de/api/interpreter"
USER_AGENT = "courtal-places-build/1.0 (https://courtal.app)"

# The six cities of the old city picker keep their ids, so ids already saved keep working (COURTAL-135).
SEED_CITY_IDS = {
    ("Cluj-Napoca", "CJ"): "cluj",
    ("București", "B"): "buc",
    ("Brașov", "BV"): "bv",
    ("Timișoara", "TM"): "tm",
    ("Iași", "IS"): "iasi",
    ("Baia Mare", "MM"): "bm",
}
BUCHAREST_COUNTY = "B"
ILFOV_COUNTY = "IF"

# Official names in metro-areas.csv that OpenStreetMap writes differently: it names these communes after their seat.
OSM_NAMES = {
    ("crișeni", "sălaj"): "Cristur-Crișeni",
    ("culciu", "satu mare"): "Culciu Mare",
}

KINDS = {"municipiu": "municipality", "muncipiu": "municipality", "oraș": "town", "orașul": "town", "comună": "commune"}

# About 50 m: keeps every boundary within a short walk of OpenStreetMap's, and the file small.
SIMPLIFY_DEGREES = 0.0005
DECIMALS = 5


# ---------------------------------------------------------------- fetch

def overpass(query: str) -> dict:
    """One Overpass query, retried with growing waits while the public server is busy."""
    data = urllib.parse.urlencode({"data": query}).encode()
    wait = 10
    for attempt in range(8):
        req = urllib.request.Request(OVERPASS, data=data, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                body = r.read()
            if body[:1] == b"{":
                return json.loads(body)
            print(f"  not JSON (attempt {attempt + 1}), waiting {wait} s", flush=True)
        except (urllib.error.URLError, TimeoutError) as e:
            print(f"  {e} (attempt {attempt + 1}), waiting {wait} s", flush=True)
        time.sleep(wait)
        wait = min(wait * 2, 300)
    raise SystemExit("Overpass did not answer; try again later.")


def fetch() -> None:
    CACHE.mkdir(exist_ok=True)
    print("Counties and their towns and communes ...", flush=True)
    counties = overpass(
        '[out:json][timeout:180];area["ISO3166-1"="RO"]["admin_level"="2"]->.ro;'
        'rel(area.ro)["boundary"="administrative"]["admin_level"="4"];out body;'
    )
    (CACHE / "counties.json").write_text(json.dumps(counties), encoding="utf-8")
    for county in counties["elements"]:
        code = county["tags"]["ISO3166-2"].removeprefix("RO-")
        target = CACHE / f"places-{code}.json"
        if target.exists():
            continue
        ids = [m["ref"] for m in county["members"] if m["type"] == "relation" and m["role"] == "subarea"]
        if code == BUCHAREST_COUNTY:
            ids = [county["id"]]  # Bucharest is one place; its sectors are not
        print(f"{county['tags']['name']}: {len(ids)} places", flush=True)
        result = overpass(f"[out:json][timeout:240];rel(id:{','.join(map(str, ids))});out geom;")
        target.write_text(json.dumps(result), encoding="utf-8")
        time.sleep(5)  # be kind to the public server
    print("Done. Now run: python build_places.py build")


# ---------------------------------------------------------------- build

def fold(text: str) -> str:
    """Lower case, no accents: "Florești" and "Floresti" compare equal."""
    text = unicodedata.normalize("NFD", text.strip())
    return re.sub(r"\s+", " ", "".join(c for c in text if not unicodedata.combining(c))).lower()


def key(name: str, county: str) -> tuple[str, str]:
    """How a place is matched by name: folded, with hyphens as spaces ("Piatra-Neamț" is "Piatra Neamț")."""
    name = OSM_NAMES.get((name.strip().lower(), county.strip().lower()), name)
    return fold(name.replace("-", " ")), fold(county)


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", fold(text)).strip("-")


def polygon_of(relation: dict):
    """The relation's outer ways minus its inner ways, as a shapely (Multi)Polygon."""
    from shapely import make_valid
    from shapely.geometry import LineString
    from shapely.ops import polygonize, unary_union

    outer, inner = [], []
    for m in relation["members"]:
        if m["type"] != "way" or "geometry" not in m:
            continue
        line = LineString([(p["lon"], p["lat"]) for p in m["geometry"]])
        (inner if m["role"] == "inner" else outer).append(line)
    shape = unary_union(list(polygonize(unary_union(outer))))
    if inner:
        shape = shape.difference(unary_union(list(polygonize(unary_union(inner)))))
    return make_valid(shape)


def rounded(geom):
    from shapely import set_precision

    return set_precision(geom, 10 ** -DECIMALS)


def metro_members() -> dict[tuple[str, str], str]:
    """(folded member name, folded county) -> (city name, county) of the active metropolitan areas."""
    members = {}
    for row in csv.DictReader(METRO.open(encoding="utf-8-sig")):
        if row["notes"].startswith("STATUS:"):
            continue  # in formation, dissolving, dissolved or never set up: see the notes
        members[key(row["member"], row["county"])] = row["city"]
    return members


def build() -> None:
    import shapely
    from shapely.geometry import mapping

    counties = json.loads((CACHE / "counties.json").read_text(encoding="utf-8"))["elements"]
    county_names = {c["tags"]["ISO3166-2"].removeprefix("RO-"): c["tags"]["name"] for c in counties}

    places = []
    for code, county in sorted(county_names.items()):
        path = CACHE / f"places-{code}.json"
        if not path.exists():
            raise SystemExit(f"{path.name} is missing; run fetch first.")
        for rel in json.loads(path.read_text(encoding="utf-8"))["elements"]:
            t = rel["tags"]
            if code == BUCHAREST_COUNTY:
                name, kind = "București", "municipality"
            else:
                name = t.get("name:ro") or t["name"]
                kind = KINDS.get(t.get("place:ro", ""))
                if kind is None:
                    raise SystemExit(f"Unknown place:ro on {name} ({code}): {t.get('place:ro')}")
            places.append({
                "osm": rel["id"], "name": name, "kind": kind, "county": county, "code": code,
                "siruta": t.get("siruta:code", ""), "shape": polygon_of(rel),
            })
    print(f"{len(places)} places in {len(county_names)} counties")

    # Ids: the seed's six cities keep theirs; the others are name and county code, for example floresti-cj.
    taken = defaultdict(list)
    for p in places:
        p["id"] = SEED_CITY_IDS.get((p["name"], p["code"])) or f"{slug(p['name'])}-{p['code'].lower()}"
        taken[p["id"]].append(p)
    for pid, same in taken.items():
        if len(same) > 1:  # two places with one name in one county: tell them apart by kind
            for p in same:
                p["id"] = f"{pid}-{p['kind']}"
    again = defaultdict(list)
    for p in places:
        again[p["id"]].append(p)
    for pid, same in again.items():
        if len(same) > 1:  # same name, kind and county: most likely a mistake in OpenStreetMap; check it there
            print(f"Same name, kind and county in OpenStreetMap, told apart by relation: {pid} "
                  + ", ".join(f"r{p['osm']}" for p in same))
            for p in same:
                p["id"] = f"{pid}-{p['osm']}"
    if len({p["id"] for p in places}) != len(places):
        raise SystemExit("Place ids are not unique.")

    # The city each place belongs to.
    by_name = {key(p["name"], p["county"]): p for p in places}
    members = metro_members()
    unmatched = []
    for (member, county), city in members.items():
        if (member, county) not in by_name:
            unmatched.append(f"{member} ({county})")
    for p in places:
        if p["code"] == ILFOV_COUNTY:
            p["city"] = "buc"
            continue
        city = members.get(key(p["name"], p["county"]))
        if city is None:
            p["city"] = p["id"]
            continue
        main = next((q for q in places if key(q["name"], q["county"])[0] == key(city, "")[0]
                     and q["kind"] != "commune" and key(q["name"], q["county"]) in members), None)
        if main is None:
            unmatched.append(f"city {city}")
            p["city"] = p["id"]
        else:
            p["city"] = main["id"]
    if unmatched:
        print("Not found in OpenStreetMap, check the spelling in metro-areas.csv:")
        for u in sorted(set(unmatched)):
            print("  ", u)

    # Simplify all boundaries together, so neighbours keep sharing their borders.
    simplified = shapely.coverage_simplify([p["shape"] for p in places], SIMPLIFY_DEGREES)
    for p, shape in zip(places, simplified):
        p["shape"] = rounded(shape)
        centre = p["shape"].point_on_surface()
        p["lat"], p["lng"] = round(centre.y, DECIMALS), round(centre.x, DECIMALS)

    OUT.mkdir(parents=True, exist_ok=True)
    places.sort(key=lambda p: (p["county"], fold(p["name"]), p["id"]))
    with (OUT / "places.csv").open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["id", "name", "kind", "county", "county_code", "city_id", "lat", "lng", "siruta", "osm_relation"])
        for p in places:
            w.writerow([p["id"], p["name"], p["kind"], p["county"], p["code"], p["city"], p["lat"], p["lng"],
                        p["siruta"], p["osm"]])
    boundaries = {
        "source": "OpenStreetMap contributors, ODbL",
        "built": date.today().isoformat(),
        "places": {p["id"]: mapping(p["shape"])["coordinates"] if p["shape"].geom_type == "MultiPolygon"
                   else [mapping(p["shape"])["coordinates"]] for p in places},
    }
    with gzip.open(OUT / "boundaries.json.gz", "wt", encoding="utf-8") as f:
        json.dump(boundaries, f, separators=(",", ":"))

    cities = sorted({p["city"] for p in places})
    grouped = defaultdict(int)
    for p in places:
        if p["city"] != p["id"]:
            grouped[p["city"]] += 1
    print(f"{len(cities)} cities; places joined to a city: "
          + ", ".join(f"{c} {n}" for c, n in sorted(grouped.items(), key=lambda x: -x[1])))
    print(f"Wrote {OUT / 'places.csv'} and boundaries.json.gz "
          f"({(OUT / 'boundaries.json.gz').stat().st_size // 1024} KB)")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # county names have diacritics; Windows consoles do not default to UTF-8
    command = sys.argv[1] if len(sys.argv) > 1 else ""
    if command == "fetch":
        fetch()
    elif command == "build":
        build()
    else:
        raise SystemExit(__doc__)
