-- A price the staff gave one booking, and whether it was paid in cash or by card (COURTAL-333). Bookings paid before
-- this do not say how. Blocked times that repeat use court_bookings.series_id, as weekly bookings do.
ALTER TABLE court_bookings
    ADD COLUMN own_price BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN paid_with TEXT CHECK (paid_with IN ('cash', 'card')),
    ADD CONSTRAINT court_bookings_paid_with CHECK (paid_with IS NULL OR paid);
