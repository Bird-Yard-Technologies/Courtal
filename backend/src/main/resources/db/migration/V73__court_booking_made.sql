-- A confirmation after booking a court in the app (COURTAL-373).

ALTER TABLE notifications DROP CONSTRAINT notifications_type_check;
ALTER TABLE notifications
    ADD CONSTRAINT notifications_type_check
        CHECK (type IN ('join_request', 'request_accepted', 'request_declined', 'game_changed', 'game_cancelled',
                        'chat_message', 'match_found', 'payment_request', 'payment_reminder', 'next_occurrence',
                        'player_left', 'player_joined', 'removed_from_game', 'added_to_game', 'game_reminder',
                        'confirm_reminder',
                        'group_join_request', 'group_invitation', 'group_request_accepted', 'sign_up_open',
                        'sign_up_result', 'spot_offer', 'spot_filled', 'not_enough_players', 'sign_up_reminder',
                        'court_booking_moved', 'court_booking_cancelled', 'court_booking_reminder',
                        'court_booking_made'));

ALTER TABLE notification_settings DROP CONSTRAINT notification_settings_type_check;
ALTER TABLE notification_settings
    ADD CONSTRAINT notification_settings_type_check
        CHECK (type IN ('join_request', 'request_accepted', 'request_declined', 'game_changed', 'game_cancelled',
                        'chat_message', 'match_found', 'payment_request', 'payment_reminder', 'next_occurrence',
                        'player_left', 'player_joined', 'removed_from_game', 'added_to_game', 'game_reminder',
                        'confirm_reminder',
                        'group_join_request', 'group_invitation', 'group_request_accepted', 'sign_up_open',
                        'sign_up_result', 'spot_offer', 'spot_filled', 'not_enough_players', 'sign_up_reminder',
                        'court_booking_moved', 'court_booking_cancelled', 'court_booking_reminder',
                        'court_booking_made'));
