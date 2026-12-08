-- Games, the spots in them and the times "Find one later" players can play (COURTAL-57).

CREATE TABLE games (
    id                  uuid PRIMARY KEY,
    organiser_id        uuid REFERENCES users (id) ON DELETE SET NULL, -- null once the organiser deleted their account
    sport_id            text        NOT NULL REFERENCES sports (id),
    format_id           text        NOT NULL,
    positions_enabled   boolean     NOT NULL,
    level_id            text        NOT NULL REFERENCES levels (id),
    city_id             text        NOT NULL REFERENCES cities (id),
    venue_id            text REFERENCES venues (id),
    custom_venue_name   text,
    court               text        NOT NULL CHECK (court IN ('have', 'find_later')),
    starts_at           timestamptz, -- court = have; Find-one-later games get it once the time is set
    length_minutes      smallint    NOT NULL CHECK (length_minutes IN (60, 90, 120)),
    candidate_days      date[]      NOT NULL DEFAULT '{}',
    time_window_ids     text[]      NOT NULL DEFAULT '{}',
    repeat              text        NOT NULL DEFAULT 'once' CHECK (repeat IN ('once', 'weekly', 'biweekly')),
    series_id           uuid,                                    -- repeating games, later (E10)
    visibility          text        NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'open')),
    public_position_ids text[]      NOT NULL DEFAULT '{}',
    link_join           text        NOT NULL CHECK (link_join IN ('instant', 'approval')), -- decision D2
    invite_code         text        NOT NULL CHECK (invite_code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4,8}$'),
    status              text        NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'cancelled', 'finished')),
    price_bani          integer CHECK (price_bani >= 0),         -- cost split, later (E10)
    payment_method      text,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    cancelled_at        timestamptz,
    CONSTRAINT games_format FOREIGN KEY (sport_id, format_id) REFERENCES formats (sport_id, id),
    CONSTRAINT games_invite_code_unique UNIQUE (invite_code),
    CONSTRAINT games_one_venue CHECK ((venue_id IS NULL) <> (custom_venue_name IS NULL)),
    CONSTRAINT games_start_when_court CHECK (court <> 'have' OR starts_at IS NOT NULL)
);

CREATE INDEX games_organiser ON games (organiser_id);
CREATE INDEX games_upcoming ON games (city_id, sport_id, starts_at) WHERE status = 'scheduled';

-- One row per spot taken or asked for.
CREATE TABLE memberships (
    id            uuid PRIMARY KEY,
    game_id       uuid        NOT NULL REFERENCES games (id) ON DELETE CASCADE,
    user_id       uuid REFERENCES users (id) ON DELETE SET NULL,
    guest_name    text,                                  -- a friend the organiser added by name
    former_player boolean     NOT NULL DEFAULT false,    -- the player deleted their account
    position_id   text REFERENCES positions (id),        -- null when positions are off
    role          text        NOT NULL CHECK (role IN ('organiser', 'player')),
    status        text        NOT NULL CHECK (status IN ('requested', 'accepted', 'declined', 'removed', 'left')),
    source        text        NOT NULL CHECK (source IN ('organiser', 'added_by_organiser', 'invite_link', 'public_list')),
    paid          boolean     NOT NULL DEFAULT false,
    paid_at       timestamptz,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT memberships_who CHECK (user_id IS NOT NULL OR guest_name IS NOT NULL OR former_player)
);

CREATE INDEX memberships_game ON memberships (game_id);
CREATE INDEX memberships_user ON memberships (user_id);
-- A person holds or asks for one spot per game at a time.
CREATE UNIQUE INDEX memberships_one_active_per_user
    ON memberships (game_id, user_id) WHERE user_id IS NOT NULL AND status IN ('requested', 'accepted');

-- For "Find one later" games: when each player can play.
CREATE TABLE membership_availability (
    membership_id  uuid NOT NULL REFERENCES memberships (id) ON DELETE CASCADE,
    day            date NOT NULL,
    time_window_id text NOT NULL CHECK (time_window_id IN ('anytime', 'morning', 'midday', 'afternoon', 'evening')),
    PRIMARY KEY (membership_id, day, time_window_id)
);
