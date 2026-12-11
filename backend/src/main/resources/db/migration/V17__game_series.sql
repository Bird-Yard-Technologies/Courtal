-- COURTAL-91: repeating games (E10, decision D8). A series creates each next game 3 days before its day. The new game
-- takes the series' saved settings and keeps last time's players, who each confirm for the week.

CREATE TABLE game_series (
    id               uuid PRIMARY KEY,
    organiser_id     uuid REFERENCES users (id) ON DELETE SET NULL,
    repeat           text        NOT NULL CHECK (repeat IN ('weekly', 'biweekly')),
    status           text        NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'ended')),
    start_time       time        NOT NULL,                       -- local time in Cluj, kept across clock changes
    next_day         date        NOT NULL,                       -- the day of the next game not created yet
    ends_on          date,                                       -- the last day a game may be on
    template         jsonb       NOT NULL,                       -- the settings the next games get (GameSeries.Template)
    created_at       timestamptz NOT NULL,
    updated_at       timestamptz NOT NULL
);

CREATE INDEX game_series_due ON game_series (next_day) WHERE status = 'active';

-- games.series_id has been there since V7; it now points at a series.
ALTER TABLE games
    ADD CONSTRAINT games_series FOREIGN KEY (series_id) REFERENCES game_series (id) ON DELETE SET NULL;

CREATE INDEX games_series ON games (series_id, starts_at);

-- A player carried over to the next game of a series holds the spot but has not confirmed for that week yet (D8).
ALTER TABLE memberships
    ADD COLUMN confirmed boolean NOT NULL DEFAULT true;
