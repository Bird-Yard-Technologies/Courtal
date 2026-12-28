-- COURTAL-413: money taken by card can be given back in cash. Then the cash of that booking is below zero, as in the
-- till, and only the sum of the three cannot be.
ALTER TABLE court_bookings
    DROP CONSTRAINT court_bookings_collected_cash_ron_check,
    DROP CONSTRAINT court_bookings_collected_card_ron_check,
    DROP CONSTRAINT court_bookings_collected_other_ron_check,
    ADD CONSTRAINT court_bookings_collected_check
        CHECK (collected_cash_ron + collected_card_ron + collected_other_ron >= 0);
