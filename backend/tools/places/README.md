# Places

Builds the list of Romania's towns and communes that the backend loads (decision D5, COURTAL-134):

- `src/main/resources/places/places.csv`: one row per place, with its county, the city it belongs to, a point inside it and, where OpenStreetMap has it, its SIRUTA code. `PlaceLoader` loads it into the `places` and `cities` tables when the backend starts.
- `src/main/resources/places/boundaries.json.gz`: each place's boundary, simplified to about 50 m. `PlaceLocator` keeps it in memory to find the place a location is in.

Both come from OpenStreetMap, under the ODbL. Wherever a place's boundary or location is shown on a map, show "OpenStreetMap contributors".

## Which city a place belongs to

- A commune or town in a city's official metropolitan area belongs to that city, with the members listed in `metro-areas.csv`. Florești and Apahida belong to Cluj-Napoca.
- Every place in Ilfov belongs to Bucharest, which is one place: its six sectors are not places.
- Every other place is its own city.

`metro-areas.csv` lists every metropolitan area found on 2026-12-15, one row per member, with its source, the source's date and a confidence:
- `high`: the association's own current member list;
- `medium`: official, but old, partial or disputed;
- `low`: no official list found.

Rows whose notes start with `STATUS:` are areas that are being set up, dissolving, dissolved or were never set up. The build leaves them out. **The team reviews this file** (D5); change a row, then build again.

## Ids

- The six cities of the old city picker keep their ids: `cluj`, `buc`, `bv`, `tm`, `iasi`, `bm`.
- Every other place is its name without accents and its county code, for example `floresti-cj` or `voluntari-if`.
- When two places of one county share a name, the id ends in the kind, for example `-town` or `-commune`.

Ids must never change once people use them. A rebuild keeps them as long as names and counties do not change.

## Rebuilding

Needs Python 3.11 or newer and shapely 2.1 or newer (`pip install shapely`).

```
python build_places.py fetch    # downloads from the public Overpass server into .cache/; slow when it is busy
python build_places.py build    # writes the two files above
```

- `fetch` asks Overpass for every county and its towns and communes, one county at a time, and retries while the server is busy. Delete `.cache/` to download again.
- `build` prints the metropolitan-area members it could not find in OpenStreetMap; fix their spelling in `metro-areas.csv`.
- Check the counts it prints, then commit both files. The backend loads the new list on its next start.
