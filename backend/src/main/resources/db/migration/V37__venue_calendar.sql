-- The venue calendar (COURTAL-233, decisions D30 and D31): venues that use it, their courts, opening hours, closed
-- days, and the bookings and blocked times on the courts. It is the only place court bookings are kept; the WhatsApp
-- bot books into it. A customer's name and phone are for that venue's admins only.

-- Two bookings or blocks on one court can never overlap, whoever makes them: checked by the database itself.
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE managed_venues (
    id                    UUID PRIMARY KEY,
    -- The word in the venue's WhatsApp link ("Rezervare demo").
    slug                  TEXT        NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{2,40}$'),
    name                  TEXT        NOT NULL,
    -- The same place in Courtal's public list of venues, if it is there.
    courtal_venue_id      TEXT REFERENCES venues (id),
    whatsapp_enabled      BOOLEAN     NOT NULL DEFAULT FALSE,
    -- Booking rules for players (the bot), with the defaults of a new venue.
    slot_step_minutes     INTEGER     NOT NULL DEFAULT 30 CHECK (slot_step_minutes IN (15, 30, 60)),
    lengths_minutes       INTEGER[]   NOT NULL DEFAULT '{60,90,120}',
    min_notice_minutes    INTEGER     NOT NULL DEFAULT 60 CHECK (min_notice_minutes BETWEEN 0 AND 10080),
    max_days_ahead        INTEGER     NOT NULL DEFAULT 14 CHECK (max_days_ahead BETWEEN 0 AND 90),
    cancel_notice_minutes INTEGER     NOT NULL DEFAULT 240 CHECK (cancel_notice_minutes BETWEEN 0 AND 10080),
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE managed_courts (
    id                 UUID PRIMARY KEY,
    venue_id           UUID        NOT NULL REFERENCES managed_venues (id) ON DELETE CASCADE,
    name               TEXT        NOT NULL,
    sport_ids          TEXT[]      NOT NULL CHECK (cardinality(sport_ids) >= 1),
    surface            TEXT CHECK (surface IN ('clay', 'hard', 'grass')),
    indoor             BOOLEAN,
    price_per_hour_ron INTEGER     NOT NULL DEFAULT 0 CHECK (price_per_hour_ron BETWEEN 0 AND 10000),
    sort_order         INTEGER     NOT NULL DEFAULT 0,
    -- Taken out: hidden from the calendar and the bot, its past bookings kept.
    active             BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX managed_courts_venue ON managed_courts (venue_id, sort_order);

-- Opening hours as local times in Romania, in minutes from midnight, so 08:00 stays 08:00 when the clocks change.
-- Rows with no court are the venue's; a court with rows of its own uses only those. Several rows on a day make a
-- midday break; no row on a day means closed.
CREATE TABLE opening_hours (
    id            BIGSERIAL PRIMARY KEY,
    venue_id      UUID     NOT NULL REFERENCES managed_venues (id) ON DELETE CASCADE,
    court_id      UUID REFERENCES managed_courts (id) ON DELETE CASCADE,
    -- 1 Monday to 7 Sunday.
    weekday       SMALLINT NOT NULL CHECK (weekday BETWEEN 1 AND 7),
    opens_minute  INTEGER  NOT NULL CHECK (opens_minute BETWEEN 0 AND 1410),
    closes_minute INTEGER  NOT NULL CHECK (closes_minute BETWEEN 30 AND 1440),
    CHECK (closes_minute > opens_minute)
);

CREATE INDEX opening_hours_venue ON opening_hours (venue_id, court_id, weekday);

CREATE TABLE closed_days (
    id       UUID PRIMARY KEY,
    venue_id UUID NOT NULL REFERENCES managed_venues (id) ON DELETE CASCADE,
    -- One court, or the whole venue when null.
    court_id UUID REFERENCES managed_courts (id) ON DELETE CASCADE,
    day      DATE NOT NULL,
    reason   TEXT
);

CREATE INDEX closed_days_venue ON closed_days (venue_id, day);

-- Bookings and blocked times share one table, so one rule keeps them from overlapping.
CREATE TABLE court_bookings (
    id              UUID PRIMARY KEY,
    venue_id        UUID        NOT NULL REFERENCES managed_venues (id) ON DELETE CASCADE,
    court_id        UUID        NOT NULL REFERENCES managed_courts (id) ON DELETE CASCADE,
    kind            TEXT        NOT NULL CHECK (kind IN ('booking', 'block')),
    starts_at       TIMESTAMPTZ NOT NULL,
    ends_at         TIMESTAMPTZ NOT NULL,
    -- Only a confirmed booking or block holds the court.
    status          TEXT        NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
    -- For bookings.
    sport_id        TEXT,
    source          TEXT CHECK (source IN ('manual', 'whatsapp')),
    customer_name   TEXT,
    -- E.164, with + and the country code. Never in a URL or a log.
    customer_phone  TEXT,
    price_ron       INTEGER     NOT NULL DEFAULT 0,
    paid            BOOLEAN     NOT NULL DEFAULT FALSE,
    no_show         BOOLEAN     NOT NULL DEFAULT FALSE,
    cancelled_by    TEXT CHECK (cancelled_by IN ('customer', 'venue')),
    -- The bot's key, so the same request sent twice makes one booking.
    idempotency_key UUID UNIQUE,
    -- For blocks.
    block_reason    TEXT CHECK (block_reason IN ('maintenance', 'rain', 'other')),
    version         INTEGER     NOT NULL DEFAULT 1,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (ends_at > starts_at),
    CHECK (kind = 'block' OR (sport_id IS NOT NULL AND source IS NOT NULL)),
    CONSTRAINT court_bookings_no_overlap
        EXCLUDE USING gist (court_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
        WHERE (status = 'confirmed')
);

CREATE INDEX court_bookings_venue_time ON court_bookings (venue_id, starts_at);
CREATE INDEX court_bookings_phone ON court_bookings (customer_phone) WHERE customer_phone IS NOT NULL;
