-- COURTAL-375 (decision D38): Enjoy takes players' bookings, in the app and on WhatsApp. Its staff can turn them off.
UPDATE managed_venues SET app_bookings_enabled = TRUE, whatsapp_enabled = TRUE
WHERE id = 'e2b1f0a4-7c3d-4f6e-8a95-1d2c3b4a5f60';

-- A pretend calendar of a venue in Courtal's list that has not joined: only the Courtal team can book it.
ALTER TABLE managed_venues ADD COLUMN trial_of TEXT REFERENCES venues (id) ON DELETE CASCADE;
CREATE UNIQUE INDEX managed_venues_trial_of ON managed_venues (trial_of);
ALTER TABLE managed_venues ADD CONSTRAINT managed_venues_trial_is_not_listed
    CHECK (trial_of IS NULL OR courtal_venue_id IS NULL AND NOT app_bookings_enabled AND NOT whatsapp_enabled);

-- "Baza demo Courtal" is not offered any more. Its bookings stay.
UPDATE managed_venues SET app_bookings_enabled = FALSE, whatsapp_enabled = FALSE
WHERE id = '0b9c6f5e-4a51-4d8e-9a3f-5d0a1c2e7b10';
