-- Find a match (COURTAL-82): game level ranges, match requests and the games that fit them (decisions D7 and D24).

-- A game's level is a range on the 0 to 7 scale (D24). The ranges come from the seed's LEVELS, so they are empty
-- until the reference data loader has run; a level without a range matches nobody.
ALTER TABLE levels
    ADD COLUMN level_from numeric(2,1) CHECK (level_from BETWEEN 0 AND 7),
    ADD COLUMN level_to   numeric(2,1) CHECK (level_to BETWEEN 0 AND 7),
    ADD CONSTRAINT levels_whole_range CHECK ((level_from IS NULL) = (level_to IS NULL) AND level_from <= level_to);

-- What someone asked for on the Find a match sheet. It stays open until they cancel it.
CREATE TABLE match_requests (
    id              uuid PRIMARY KEY,
    user_id         uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    status          text        NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'cancelled')),
    sport_id        text        NOT NULL REFERENCES sports (id),
    city_id         text        NOT NULL REFERENCES cities (id),
    distance_km     smallint    NOT NULL CHECK (distance_km IN (3, 5, 10)),
    -- The device's location when the request was sent or last edited. Empty when the player refused: games then
    -- match on the city (D7). Only its owner ever gets it back.
    near_lat        double precision CHECK (near_lat BETWEEN -90 AND 90),
    near_lng        double precision CHECK (near_lng BETWEEN -180 AND 180),
    days            date[]      NOT NULL,
    per_day         boolean     NOT NULL,
    time_window_ids text[]      NOT NULL DEFAULT '{}', -- per_day off: these windows on every day
    hours_by_day    jsonb       NOT NULL DEFAULT '{}', -- per_day on: {"2026-12-12": [10, 11, 12]}
    created_at      timestamptz NOT NULL,
    updated_at      timestamptz NOT NULL,
    cancelled_at    timestamptz,
    CONSTRAINT match_requests_whole_location CHECK ((near_lat IS NULL) = (near_lng IS NULL))
);

-- "Your requests" on Home: my open requests, newest first.
CREATE INDEX match_requests_mine ON match_requests (user_id, created_at DESC, id DESC) WHERE status = 'open';
-- The open requests a new or changed game is checked against.
CREATE INDEX match_requests_open ON match_requests (city_id, sport_id) WHERE status = 'open';

-- The games that fit a request on sport, city, level, time and distance. Kept up to date when the request, the
-- game or the player's level changes. Whether the game still has a free public spot and is still ahead is checked
-- when the matches are read, because those change without anyone touching the request.
CREATE TABLE match_request_matches (
    request_id  uuid         NOT NULL REFERENCES match_requests (id) ON DELETE CASCADE,
    game_id     uuid         NOT NULL REFERENCES games (id) ON DELETE CASCADE,
    distance_km numeric(4,1),            -- from the request's location to the venue; empty when it was not measured
    matched_at  timestamptz  NOT NULL,
    -- When the player was told about this match, or saw it on the results screen. Empty until then, so a game that
    -- was full when it matched is announced once a spot frees up.
    seen_at     timestamptz,
    PRIMARY KEY (request_id, game_id)
);

CREATE INDEX match_request_matches_game ON match_request_matches (game_id);
