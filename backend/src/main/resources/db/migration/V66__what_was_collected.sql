-- How much the venue has collected for a booking (COURTAL-349), so a longer booking shows the difference as still to
-- collect, and a cancelled one what there is to give back. "Other" is money marked as paid without saying how. Until now
-- a paid booking was paid in full, in cash or by card: paid_with, which these replace.
ALTER TABLE court_bookings
    ADD COLUMN collected_cash_ron  INTEGER NOT NULL DEFAULT 0 CHECK (collected_cash_ron >= 0),
    ADD COLUMN collected_card_ron  INTEGER NOT NULL DEFAULT 0 CHECK (collected_card_ron >= 0),
    ADD COLUMN collected_other_ron INTEGER NOT NULL DEFAULT 0 CHECK (collected_other_ron >= 0);

UPDATE court_bookings
SET collected_cash_ron  = CASE WHEN paid_with = 'cash' THEN price_ron ELSE 0 END,
    collected_card_ron  = CASE WHEN paid_with = 'card' THEN price_ron ELSE 0 END,
    collected_other_ron = CASE WHEN paid_with IS NULL THEN price_ron ELSE 0 END
WHERE paid;

ALTER TABLE court_bookings DROP COLUMN paid_with;
