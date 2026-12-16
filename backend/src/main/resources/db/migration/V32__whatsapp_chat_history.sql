-- The last messages of each chat with the WhatsApp bot (COURTAL-254, decision D34), so the language model can follow
-- "at 20 instead". At most 12 short turns, deleted with the chat 30 days after the player's last message.
ALTER TABLE whatsapp_chats ADD COLUMN history JSONB NOT NULL DEFAULT '[]';
