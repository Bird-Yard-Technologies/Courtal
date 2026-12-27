-- The day of a series a blocked time belongs to (COURTAL-360). A block around bookings is saved in parts, one for each
-- free stretch; the parts of the same day and court are opened again together.
ALTER TABLE court_bookings
    ADD COLUMN block_day DATE;
