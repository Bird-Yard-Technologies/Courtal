-- COURTAL-174: the organiser hears when a player leaves or joins from the link, and a removed player hears about it.
-- The chat says who left or joined.

-- Every type in the contract's NotificationType (COURTAL-173 and the group types of COURTAL-153), so later stories do
-- not need to widen the lists again.
ALTER TABLE notifications DROP CONSTRAINT notifications_type_check;
ALTER TABLE notifications
    ADD CONSTRAINT notifications_type_check
        CHECK (type IN ('join_request', 'request_accepted', 'request_declined', 'game_changed', 'game_cancelled',
                        'chat_message', 'match_found', 'payment_request', 'payment_reminder', 'next_occurrence',
                        'player_left', 'player_joined', 'removed_from_game', 'game_reminder', 'confirm_reminder',
                        'group_join_request', 'group_invitation', 'group_request_accepted', 'sign_up_open',
                        'sign_up_result', 'spot_offer', 'spot_filled'));

ALTER TABLE notification_settings DROP CONSTRAINT notification_settings_type_check;
ALTER TABLE notification_settings
    ADD CONSTRAINT notification_settings_type_check
        CHECK (type IN ('join_request', 'request_accepted', 'request_declined', 'game_changed', 'game_cancelled',
                        'chat_message', 'match_found', 'payment_request', 'payment_reminder', 'next_occurrence',
                        'player_left', 'player_joined', 'removed_from_game', 'game_reminder', 'confirm_reminder',
                        'group_join_request', 'group_invitation', 'group_request_accepted', 'sign_up_open',
                        'sign_up_result', 'spot_offer', 'spot_filled'));

-- "Vlad left" and "Vlad joined" in the chat. The message keeps who it is about; once that person deletes their
-- account it reads as a former player, like a message they wrote.
ALTER TABLE chat_messages DROP CONSTRAINT chat_messages_system_key_check;
ALTER TABLE chat_messages
    ADD CONSTRAINT chat_messages_system_key_check
        CHECK (system_key IN ('chat_opened', 'payment_requested', 'payment_reminder', 'player_left', 'player_joined'));

ALTER TABLE chat_messages ADD COLUMN about_user_id uuid REFERENCES users (id) ON DELETE SET NULL;

CREATE INDEX chat_messages_about ON chat_messages (about_user_id) WHERE about_user_id IS NOT NULL;
