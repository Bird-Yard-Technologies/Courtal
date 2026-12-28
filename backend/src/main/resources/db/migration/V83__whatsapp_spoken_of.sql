-- The booking the chat was last about, once it is made, moved or written about by its venue: "another time" and "how much
-- is it" right after are about that one (COURTAL-414).
ALTER TABLE whatsapp_chats ADD COLUMN spoken_of UUID;
