-- Keeping the WhatsApp bot to Courtal (COURTAL-304, decision D36): how many messages in a row were about something else,
-- and until when the bot only uses its buttons after too many.
ALTER TABLE whatsapp_chats
    ADD COLUMN off_topic    INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN paused_until TIMESTAMPTZ;
