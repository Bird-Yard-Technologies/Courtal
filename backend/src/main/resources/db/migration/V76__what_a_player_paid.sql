-- What a player paid when the organiser marked them Paid (COURTAL-395): the share changes when players come and go, and
-- the difference is shown to both. NULL while not paid, and for those marked before this without a request.
ALTER TABLE memberships ADD COLUMN paid_ron integer CHECK (paid_ron >= 0);

UPDATE memberships m SET paid_ron = r.amount_ron
FROM payment_requests r
WHERE r.membership_id = m.id AND m.paid;
