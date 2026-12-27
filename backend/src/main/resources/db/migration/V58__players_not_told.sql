-- The venue moved or cancelled a WhatsApp booking and the player could not be told (COURTAL-281): Meta takes no free
-- message 24 hours after their last one. The calendar then asks the staff to call.
ALTER TABLE calendar_events ADD COLUMN message_id text;
ALTER TABLE calendar_events ADD COLUMN not_told_at timestamptz;
ALTER TABLE calendar_events ADD COLUMN called_at timestamptz;

-- Meta says later, by the message's id, that one it took was not delivered.
CREATE INDEX calendar_events_message ON calendar_events (message_id) WHERE message_id IS NOT NULL;
CREATE INDEX calendar_events_not_told ON calendar_events (booking_id) WHERE not_told_at IS NOT NULL AND called_at IS NULL;
