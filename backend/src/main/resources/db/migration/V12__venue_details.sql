-- The venue sheet's details (COURTAL-86). They are still being collected (COURTAL-85), so every one is optional and
-- the seed does not carry them yet.

ALTER TABLE venues
    ADD COLUMN latitude    double precision CHECK (latitude BETWEEN -90 AND 90),
    ADD COLUMN longitude   double precision CHECK (longitude BETWEEN -180 AND 180),
    ADD COLUMN booking_url text,
    ADD COLUMN phone       text,
    ADD COLUMN photos      text[] NOT NULL DEFAULT '{}',
    ADD CONSTRAINT venues_whole_location CHECK ((latitude IS NULL) = (longitude IS NULL));

-- Venues of one city, for the Courts tab.
CREATE INDEX venues_city ON venues (city_id, name);
