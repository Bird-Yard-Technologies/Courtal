-- The venue's message or a reminder came after the bot's last question (COURTAL-392): a typed "yes" may be about that,
-- so the bot asks once more.
ALTER TABLE whatsapp_chats ADD COLUMN interrupted BOOLEAN NOT NULL DEFAULT FALSE;
