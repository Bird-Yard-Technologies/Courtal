-- When money was taken for a booking or given back (COURTAL-409), so a day's total matches the till also when the
-- booking is on another day. Money given back is below zero.
CREATE TABLE court_money (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID        NOT NULL REFERENCES court_bookings (id) ON DELETE CASCADE,
    venue_id   UUID        NOT NULL REFERENCES managed_venues (id) ON DELETE CASCADE,
    taken_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    cash_ron   INTEGER     NOT NULL,
    card_ron   INTEGER     NOT NULL,
    other_ron  INTEGER     NOT NULL
);

CREATE INDEX court_money_venue ON court_money (venue_id, taken_at);
CREATE INDEX court_money_booking ON court_money (booking_id);

-- Nobody wrote down when it was taken until now: the last change is the closest there is.
INSERT INTO court_money (booking_id, venue_id, taken_at, cash_ron, card_ron, other_ron)
SELECT id, venue_id, coalesce(changed_at, created_at), collected_cash_ron, collected_card_ron, collected_other_ron
FROM court_bookings
WHERE collected_cash_ron + collected_card_ron + collected_other_ron > 0;
