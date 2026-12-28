-- A player asks to be told when a taken hour at a venue can be booked again (COURTAL-399).

CREATE TABLE court_alerts (
    id             UUID PRIMARY KEY,
    user_id        UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    venue_id       UUID        NOT NULL REFERENCES managed_venues (id) ON DELETE CASCADE,
    sport_id       TEXT        NOT NULL,
    starts_at      TIMESTAMPTZ NOT NULL,
    length_minutes INTEGER     NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL,
    -- When they were told; each request is answered once.
    told_at        TIMESTAMPTZ
);
CREATE UNIQUE INDEX court_alerts_open
    ON court_alerts (user_id, venue_id, sport_id, starts_at, length_minutes) WHERE told_at IS NULL;
CREATE INDEX court_alerts_waiting ON court_alerts (starts_at) WHERE told_at IS NULL;

ALTER TABLE notifications ADD COLUMN court_alert_id UUID REFERENCES court_alerts (id) ON DELETE SET NULL;
CREATE INDEX notifications_court_alert ON notifications (court_alert_id) WHERE court_alert_id IS NOT NULL;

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
                        'court_booking_made', 'court_free'));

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
                        'court_booking_made', 'court_free'));
