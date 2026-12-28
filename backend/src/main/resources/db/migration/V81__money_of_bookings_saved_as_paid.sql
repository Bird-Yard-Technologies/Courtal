-- COURTAL-412: a booking saved as already paid was written down wrong in court_money since V80: with cash or card its
-- price was also taken off "other", and paid another way it was missing. What was written down for a booking must add
-- up to what was collected for it, so the difference is added at the moment the booking was made, when it went wrong.
INSERT INTO court_money (booking_id, venue_id, taken_at, cash_ron, card_ron, other_ron)
SELECT b.id, b.venue_id, b.created_at,
       b.collected_cash_ron - coalesce(m.cash, 0),
       b.collected_card_ron - coalesce(m.card, 0),
       b.collected_other_ron - coalesce(m.other, 0)
FROM court_bookings b
LEFT JOIN (SELECT booking_id, sum(cash_ron) AS cash, sum(card_ron) AS card, sum(other_ron) AS other
           FROM court_money GROUP BY booking_id) m ON m.booking_id = b.id
WHERE (b.collected_cash_ron, b.collected_card_ron, b.collected_other_ron)
      IS DISTINCT FROM (coalesce(m.cash, 0), coalesce(m.card, 0), coalesce(m.other, 0));
