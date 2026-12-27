-- The court booked for a game (COURTAL-275, decision D35). On the game and not on the booking, so the launch reset can
-- empty the games and keep the venues' bookings. A booking is for one game at most; cancelling the game lets go of it.
ALTER TABLE games ADD COLUMN court_booking_id UUID REFERENCES court_bookings (id) ON DELETE SET NULL;
CREATE UNIQUE INDEX games_court_booking ON games (court_booking_id) WHERE court_booking_id IS NOT NULL;
