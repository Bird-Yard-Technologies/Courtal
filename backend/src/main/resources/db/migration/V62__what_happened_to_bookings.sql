-- What the calendar's staff see about a booking and its player never does (COURTAL-332).
ALTER TABLE court_bookings
    ADD COLUMN note              TEXT CHECK (char_length(note) <= 300),
    -- The staff member who added it. Empty for a player's own, and for those from before this.
    ADD COLUMN added_by          UUID REFERENCES users (id) ON DELETE SET NULL,
    ADD COLUMN changed_at        TIMESTAMPTZ,
    ADD COLUMN changed_by        UUID REFERENCES users (id) ON DELETE SET NULL,
    ADD COLUMN changed_by_player BOOLEAN NOT NULL DEFAULT FALSE,
    -- The last thing its player did, until someone at the venue has seen it.
    ADD COLUMN player_change     TEXT CHECK (player_change IN ('booked', 'moved', 'cancelled')),
    ADD COLUMN player_change_at  TIMESTAMPTZ;

CREATE INDEX court_bookings_player_change ON court_bookings (venue_id) WHERE player_change IS NOT NULL;
CREATE INDEX court_bookings_added_by ON court_bookings (added_by) WHERE added_by IS NOT NULL;
CREATE INDEX court_bookings_changed_by ON court_bookings (changed_by) WHERE changed_by IS NOT NULL;

-- A cancelled booking that the staff brought back: its player has to hear it too.
ALTER TABLE calendar_events DROP CONSTRAINT calendar_events_type_check;
ALTER TABLE calendar_events
    ADD CONSTRAINT calendar_events_type_check
        CHECK (type IN ('booking_cancelled', 'booking_moved', 'booking_restored'));
