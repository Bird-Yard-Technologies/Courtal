-- The bot's last question about moving a booking, or "Morning or evening?" (COURTAL-397): its rows, so that a typed one
-- does what a tap does, and an hour written together with the day, until the length is known.
ALTER TABLE whatsapp_chats ADD COLUMN listed JSONB;
ALTER TABLE whatsapp_chats ADD COLUMN wanted_time TEXT;
