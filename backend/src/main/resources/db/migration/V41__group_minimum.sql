-- COURTAL-190: a group's minimum to play, the organiser's answer when a game closes below it, and the one sign-up
-- reminder to members who have not answered.
ALTER TABLE groups ADD COLUMN min_players SMALLINT CHECK (min_players BETWEEN 2 AND 14);

ALTER TABLE games ADD COLUMN sign_up_below_minimum TEXT CHECK (sign_up_below_minimum IN ('waiting', 'playing'));
ALTER TABLE games ADD COLUMN sign_up_reminded_at TIMESTAMPTZ;

ALTER TABLE notifications DROP CONSTRAINT notifications_type_check;
ALTER TABLE notifications
    ADD CONSTRAINT notifications_type_check
        CHECK (type IN ('join_request', 'request_accepted', 'request_declined', 'game_changed', 'game_cancelled',
                        'chat_message', 'match_found', 'payment_request', 'payment_reminder', 'next_occurrence',
                        'player_left', 'player_joined', 'removed_from_game', 'game_reminder', 'confirm_reminder',
                        'group_join_request', 'group_invitation', 'group_request_accepted', 'sign_up_open',
                        'sign_up_result', 'spot_offer', 'spot_filled', 'not_enough_players', 'sign_up_reminder'));

ALTER TABLE notification_settings DROP CONSTRAINT notification_settings_type_check;
ALTER TABLE notification_settings
    ADD CONSTRAINT notification_settings_type_check
        CHECK (type IN ('join_request', 'request_accepted', 'request_declined', 'game_changed', 'game_cancelled',
                        'chat_message', 'match_found', 'payment_request', 'payment_reminder', 'next_occurrence',
                        'player_left', 'player_joined', 'removed_from_game', 'game_reminder', 'confirm_reminder',
                        'group_join_request', 'group_invitation', 'group_request_accepted', 'sign_up_open',
                        'sign_up_result', 'spot_offer', 'spot_filled', 'not_enough_players', 'sign_up_reminder'));
