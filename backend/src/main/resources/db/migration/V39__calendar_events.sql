-- What an admin did to a WhatsApp booking, for the bot to tell the player (COURTAL-244): saved in the same
-- transaction as the change, so it is neither lost in a restart nor kept for a change that failed, and handed to the
-- bot after it. Each event is delivered once.
CREATE TABLE calendar_events (
    id                  UUID PRIMARY KEY,
    booking_id          UUID        NOT NULL REFERENCES court_bookings (id) ON DELETE CASCADE,
    type                TEXT        NOT NULL CHECK (type IN ('booking_cancelled', 'booking_moved')),
    -- For a move: where and when it was before.
    previous_court_name TEXT,
    previous_starts_at  TIMESTAMPTZ,
    previous_ends_at    TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    delivered_at        TIMESTAMPTZ,
    attempts            INTEGER     NOT NULL DEFAULT 0
);

CREATE INDEX calendar_events_waiting ON calendar_events (created_at) WHERE delivered_at IS NULL;
