-- Reference data loaded from kit/data/seed.json by ReferenceDataLoader at startup (COURTAL-40).
-- Ids are the seed's own ids (football, int, cluj), so the API and the kit use the same values.
-- These tables are filled by the loader only; never edit them by hand or in a migration.

CREATE TABLE sports (
    id                text PRIMARY KEY,
    name_en           text     NOT NULL,
    emoji             text     NOT NULL,
    default_format_id text     NOT NULL,
    sort_order        smallint NOT NULL
);

CREATE TABLE positions (
    id          text PRIMARY KEY,
    label_en    text    NOT NULL, -- the label in pickers, "Goalkeeper"
    singular_en text    NOT NULL, -- invite messages, "1 goalkeeper"
    plural_en   text    NOT NULL, -- "3 goalkeepers"
    singular_ro text    NOT NULL, -- "1 portar"
    plural_ro   text    NOT NULL, -- "3 portari"
    generic     boolean NOT NULL  -- a generic spot (Players, Right side, Left side): invites count spots instead
);

CREATE TABLE formats (
    sport_id      text     NOT NULL REFERENCES sports (id),
    id            text     NOT NULL,
    label_en      text     NOT NULL, -- "6v6"
    title_en      text     NOT NULL, -- "Football 6v6"
    title_ro      text     NOT NULL, -- "Fotbal 6v6"
    total_players smallint NOT NULL CHECK (total_players > 0),
    sort_order    smallint NOT NULL,
    PRIMARY KEY (sport_id, id)
);

CREATE TABLE format_positions (
    sport_id    text     NOT NULL,
    format_id   text     NOT NULL,
    position_id text     NOT NULL REFERENCES positions (id),
    spots       smallint NOT NULL CHECK (spots > 0),
    sort_order  smallint NOT NULL,
    PRIMARY KEY (sport_id, format_id, position_id),
    FOREIGN KEY (sport_id, format_id) REFERENCES formats (sport_id, id) ON DELETE CASCADE
);

CREATE TABLE levels (
    id         text PRIMARY KEY,
    name_en    text     NOT NULL,
    name_ro    text     NOT NULL,
    sort_order smallint NOT NULL
);

CREATE TABLE cities (
    id         text PRIMARY KEY,
    name_en    text     NOT NULL,
    sort_order smallint NOT NULL
);

CREATE TABLE venues (
    id             text PRIMARY KEY,
    city_id        text NOT NULL REFERENCES cities (id),
    name           text NOT NULL,
    short_name     text NOT NULL,
    booking_method text NOT NULL CHECK (booking_method IN ('online', 'phone', 'mixed')),
    booking_how    text NOT NULL, -- the booking line shown in the venue sheet
    address        text           -- still being collected (COURTAL-85)
);

CREATE TABLE venue_sports (
    venue_id text NOT NULL REFERENCES venues (id) ON DELETE CASCADE,
    sport_id text NOT NULL REFERENCES sports (id),
    PRIMARY KEY (venue_id, sport_id)
);

CREATE TABLE badges (
    id         text PRIMARY KEY,
    title_en   text     NOT NULL,
    target     integer  NOT NULL CHECK (target > 0),
    icon_path  text     NOT NULL, -- an SVG path in a 24 x 24 box
    sort_order smallint NOT NULL
);
