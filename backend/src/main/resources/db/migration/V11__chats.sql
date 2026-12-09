-- The group chat of every game (COURTAL-75). Decision D6: players write until the game ends, then the chat is read-only,
-- and it is deleted one year after the game ends. Each game of a repeating series has its own chat.

CREATE TABLE chats (
    id               uuid PRIMARY KEY,
    game_id          uuid        NOT NULL REFERENCES games (id) ON DELETE CASCADE,
    created_at       timestamptz NOT NULL,
    last_activity_at timestamptz NOT NULL, -- the last message, or created_at: the inbox order
    closed_at        timestamptz,          -- when it became read-only (the game's end); deleted a year later
    CONSTRAINT chats_one_per_game UNIQUE (game_id)
);

CREATE INDEX chats_closed ON chats (closed_at) WHERE closed_at IS NOT NULL;

-- Who is in a chat: the organiser and the accepted players with an account, kept in step with the game's roster.
CREATE TABLE chat_members (
    chat_id      uuid        NOT NULL REFERENCES chats (id) ON DELETE CASCADE,
    user_id      uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    joined_at    timestamptz NOT NULL,
    last_read_at timestamptz NOT NULL, -- messages after this are unread
    PRIMARY KEY (chat_id, user_id)
);

CREATE INDEX chat_members_user ON chat_members (user_id);

CREATE TABLE chat_messages (
    id         uuid PRIMARY KEY,
    chat_id    uuid        NOT NULL REFERENCES chats (id) ON DELETE CASCADE,
    user_id    uuid REFERENCES users (id) ON DELETE SET NULL, -- null for system messages and deleted accounts
    kind       text        NOT NULL CHECK (kind IN ('text', 'system')),
    system_key text CHECK (system_key IN ('chat_opened')),
    text       text CHECK (char_length(text) BETWEEN 1 AND 1000), -- plain text, never HTML
    sent_at    timestamptz NOT NULL,
    CONSTRAINT chat_messages_kind CHECK (
        (kind = 'text' AND text IS NOT NULL AND system_key IS NULL)
        OR (kind = 'system' AND text IS NULL AND system_key IS NOT NULL))
);

-- A chat's history, newest first, and its last message.
CREATE INDEX chat_messages_page ON chat_messages (chat_id, sent_at DESC, id DESC);

-- Games created before chats existed get theirs now. The closing job makes past and cancelled ones read-only.
INSERT INTO chats (id, game_id, created_at, last_activity_at)
SELECT gen_random_uuid(), g.id, g.created_at, g.created_at
FROM games g;

INSERT INTO chat_messages (id, chat_id, kind, system_key, sent_at)
SELECT gen_random_uuid(), c.id, 'system', 'chat_opened', c.created_at
FROM chats c;

INSERT INTO chat_members (chat_id, user_id, joined_at, last_read_at)
SELECT DISTINCT c.id, m.user_id, c.created_at, c.created_at
FROM chats c
JOIN memberships m ON m.game_id = c.game_id
WHERE m.status = 'accepted' AND m.user_id IS NOT NULL;
