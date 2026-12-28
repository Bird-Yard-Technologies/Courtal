-- A request that got no answer is sent again with the same key, and gives what was already made (COURTAL-420).
ALTER TABLE games ADD COLUMN request_key UUID;
CREATE UNIQUE INDEX games_request_key ON games (organiser_id, request_key) WHERE request_key IS NOT NULL;

ALTER TABLE chat_messages ADD COLUMN request_key UUID;
CREATE UNIQUE INDEX chat_messages_request_key ON chat_messages (chat_id, user_id, request_key)
    WHERE request_key IS NOT NULL;
