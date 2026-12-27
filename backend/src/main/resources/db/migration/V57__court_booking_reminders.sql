-- A booking is reminded 24 hours and 3 hours before (COURTAL-280, decision D35).

-- When the booking got its current start. A reminder whose time had already passed by then is skipped. Kept by a trigger,
-- so every way of making or moving a booking counts.
ALTER TABLE court_bookings ADD COLUMN time_set_at timestamptz;
UPDATE court_bookings SET time_set_at = created_at;
ALTER TABLE court_bookings ALTER COLUMN time_set_at SET NOT NULL;

CREATE FUNCTION court_bookings_time_set_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' OR NEW.starts_at IS DISTINCT FROM OLD.starts_at THEN
        NEW.time_set_at := now();
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER court_bookings_time_set_at BEFORE INSERT OR UPDATE ON court_bookings
    FOR EACH ROW EXECUTE FUNCTION court_bookings_time_set_at();

-- One row per booking, start and reminder, written before the message goes out: one interrupted by a restart is not sent
-- twice. Only a message that surely did not go out is tried again.
CREATE TABLE court_booking_reminders (
    booking_id uuid        NOT NULL REFERENCES court_bookings (id) ON DELETE CASCADE,
    moment     text        NOT NULL CHECK (moment IN ('day', 'hours')),
    starts_at  timestamptz NOT NULL,
    state      text        NOT NULL CHECK (state IN ('sending', 'sent', 'failed', 'skipped')),
    attempts   integer     NOT NULL,
    updated_at timestamptz NOT NULL,
    PRIMARY KEY (booking_id, moment, starts_at)
);

CREATE INDEX court_bookings_starting ON court_bookings (starts_at) WHERE kind = 'booking' AND status = 'confirmed';

-- Numbers that asked for no reminders on WhatsApp. Apart from the chats, which are forgotten after 30 days.
CREATE TABLE whatsapp_reminders_off (
    phone text        PRIMARY KEY,
    since timestamptz NOT NULL
);

ALTER TABLE notifications DROP CONSTRAINT notifications_type_check;
ALTER TABLE notifications
    ADD CONSTRAINT notifications_type_check
        CHECK (type IN ('join_request', 'request_accepted', 'request_declined', 'game_changed', 'game_cancelled',
                        'chat_message', 'match_found', 'payment_request', 'payment_reminder', 'next_occurrence',
                        'player_left', 'player_joined', 'removed_from_game', 'game_reminder', 'confirm_reminder',
                        'group_join_request', 'group_invitation', 'group_request_accepted', 'sign_up_open',
                        'sign_up_result', 'spot_offer', 'spot_filled', 'not_enough_players', 'sign_up_reminder',
                        'court_booking_moved', 'court_booking_cancelled', 'court_booking_reminder'));

ALTER TABLE notification_settings DROP CONSTRAINT notification_settings_type_check;
ALTER TABLE notification_settings
    ADD CONSTRAINT notification_settings_type_check
        CHECK (type IN ('join_request', 'request_accepted', 'request_declined', 'game_changed', 'game_cancelled',
                        'chat_message', 'match_found', 'payment_request', 'payment_reminder', 'next_occurrence',
                        'player_left', 'player_joined', 'removed_from_game', 'game_reminder', 'confirm_reminder',
                        'group_join_request', 'group_invitation', 'group_request_accepted', 'sign_up_open',
                        'sign_up_result', 'spot_offer', 'spot_filled', 'not_enough_players', 'sign_up_reminder',
                        'court_booking_moved', 'court_booking_cancelled', 'court_booking_reminder'));
