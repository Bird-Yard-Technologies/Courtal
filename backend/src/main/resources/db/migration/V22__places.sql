-- Romania's towns and communes (decision D5, COURTAL-134). PlaceLoader fills both tables from places/places.csv,
-- which tools/places/build_places.py builds from OpenStreetMap. Boundaries stay in places/boundaries.json.gz and are
-- read into memory by PlaceLocator; the database only needs each place's city and centre.

-- A place's city is a row of cities: the place itself, or the city of its metropolitan area (Florești belongs to
-- cluj), or Bucharest for every place in Ilfov. The six cities of the seed keep their ids and names.
CREATE TABLE places (
    id           text PRIMARY KEY,
    name         text             NOT NULL,
    kind         text             NOT NULL CHECK (kind IN ('municipality', 'town', 'commune')),
    county       text             NOT NULL,
    county_code  text             NOT NULL,
    city_id      text             NOT NULL REFERENCES cities (id),
    latitude     double precision NOT NULL,
    longitude    double precision NOT NULL,
    siruta       text, -- the official SIRUTA code, where OpenStreetMap has it
    osm_relation bigint           NOT NULL
);

CREATE INDEX places_city ON places (city_id);

-- Which version of places.csv is loaded, so a restart with the same file does no work.
CREATE TABLE place_data (
    only_row  boolean PRIMARY KEY DEFAULT true CHECK (only_row),
    checksum  text        NOT NULL,
    places    integer     NOT NULL,
    loaded_at timestamptz NOT NULL
);
