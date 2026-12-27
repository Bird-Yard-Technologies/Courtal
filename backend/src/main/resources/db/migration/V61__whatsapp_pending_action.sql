-- What the bot asked the player to confirm before doing it, such as leaving a game (COURTAL-285): a key for its
-- buttons, the tool and its input. Deleted with the chat, 30 days after the player's last message.
ALTER TABLE whatsapp_chats ADD COLUMN pending_action JSONB;
