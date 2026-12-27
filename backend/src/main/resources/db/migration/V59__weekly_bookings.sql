-- Bookings that repeat every week (COURTAL-249). Each week is its own booking; the series only says which belong
-- together, so a change can go on to the next ones.
ALTER TABLE court_bookings ADD COLUMN series_id UUID;

CREATE INDEX court_bookings_series ON court_bookings (series_id, starts_at) WHERE series_id IS NOT NULL;
