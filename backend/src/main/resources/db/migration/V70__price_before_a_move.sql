-- The price before the venue moved a booking, so the player hears when it changed (COURTAL-371).
ALTER TABLE calendar_events ADD COLUMN previous_price_ron integer;
