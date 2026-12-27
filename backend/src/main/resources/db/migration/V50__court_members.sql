-- Memberships ("abonament", COURTAL-298, decision D35): a venue marks a customer as a member from one day to another,
-- and they pay the member's price. They are known by their phone number. Only the venue's admins see who is a member.
CREATE TABLE court_members (
    id         UUID PRIMARY KEY,
    venue_id   UUID        NOT NULL REFERENCES managed_venues (id) ON DELETE CASCADE,
    name       TEXT        NOT NULL,
    -- E.164, with + and the country code. Never in a URL or a log.
    phone      TEXT        NOT NULL,
    first_day  DATE        NOT NULL,
    last_day   DATE        NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (last_day >= first_day),
    -- One membership per number at a venue; renewing it changes its dates.
    UNIQUE (venue_id, phone)
);

-- Whether the booking's price is the member's.
ALTER TABLE court_bookings ADD COLUMN member BOOLEAN NOT NULL DEFAULT FALSE;
