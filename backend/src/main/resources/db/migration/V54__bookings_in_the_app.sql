-- Players book a venue's courts in the Courtal app (COURTAL-274, decision D35), into the same calendar as the WhatsApp
-- bot and the venue's staff.

-- Off until the staff have entered the bookings they already have, or courts would be booked twice.
ALTER TABLE managed_venues ADD COLUMN app_bookings_enabled BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE court_bookings DROP CONSTRAINT court_bookings_source_check;
ALTER TABLE court_bookings
    ADD CONSTRAINT court_bookings_source_check CHECK (source IN ('manual', 'whatsapp', 'app'));

-- Whose booking it is, for one made in the app. Deleting the account cancels the coming ones and takes the name and
-- the number off all of them first (PlayerBookings.forget).
ALTER TABLE court_bookings ADD COLUMN user_id UUID REFERENCES users (id) ON DELETE SET NULL;
CREATE INDEX court_bookings_user ON court_bookings (user_id) WHERE user_id IS NOT NULL;

-- The player hears in Courtal what the venue did to a booking made in the app.
ALTER TABLE notifications ADD COLUMN court_booking_id UUID REFERENCES court_bookings (id) ON DELETE CASCADE;
CREATE INDEX notifications_court_booking ON notifications (court_booking_id) WHERE court_booking_id IS NOT NULL;

ALTER TABLE notifications DROP CONSTRAINT notifications_type_check;
ALTER TABLE notifications
    ADD CONSTRAINT notifications_type_check
        CHECK (type IN ('join_request', 'request_accepted', 'request_declined', 'game_changed', 'game_cancelled',
                        'chat_message', 'match_found', 'payment_request', 'payment_reminder', 'next_occurrence',
                        'player_left', 'player_joined', 'removed_from_game', 'game_reminder', 'confirm_reminder',
                        'group_join_request', 'group_invitation', 'group_request_accepted', 'sign_up_open',
                        'sign_up_result', 'spot_offer', 'spot_filled', 'not_enough_players', 'sign_up_reminder',
                        'court_booking_moved', 'court_booking_cancelled'));

ALTER TABLE notification_settings DROP CONSTRAINT notification_settings_type_check;
ALTER TABLE notification_settings
    ADD CONSTRAINT notification_settings_type_check
        CHECK (type IN ('join_request', 'request_accepted', 'request_declined', 'game_changed', 'game_cancelled',
                        'chat_message', 'match_found', 'payment_request', 'payment_reminder', 'next_occurrence',
                        'player_left', 'player_joined', 'removed_from_game', 'game_reminder', 'confirm_reminder',
                        'group_join_request', 'group_invitation', 'group_request_accepted', 'sign_up_open',
                        'sign_up_result', 'spot_offer', 'spot_filled', 'not_enough_players', 'sign_up_reminder',
                        'court_booking_moved', 'court_booking_cancelled'));
