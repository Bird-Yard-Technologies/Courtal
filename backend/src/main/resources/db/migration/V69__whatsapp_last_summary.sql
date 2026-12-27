-- What the last summary said (COURTAL-369): a typed "yes" books only right after it, at its price, and a player who gets
-- another court than the one it named is told.
ALTER TABLE whatsapp_chats
    ADD COLUMN told_ron   integer,
    ADD COLUMN told_court text;
