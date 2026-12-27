-- Talking to the assistant in the app (COURTAL-305): that a conversation took place, never what was said. Kept for a day,
-- so the app can say why one ended, and so a restarted server ends the ones it left open at OpenAI.
CREATE TABLE voice_conversations (
    id            UUID PRIMARY KEY,
    user_id       UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    call_id       TEXT        NOT NULL,
    started_at    TIMESTAMPTZ NOT NULL,
    ended_at      TIMESTAMPTZ,
    ended_because TEXT CHECK (ended_because IN ('finished', 'time', 'spent', 'off-topic', 'failed')),
    CHECK ((ended_at IS NULL) = (ended_because IS NULL))
);
CREATE INDEX voice_conversations_user ON voice_conversations (user_id);
CREATE INDEX voice_conversations_open ON voice_conversations (started_at) WHERE ended_at IS NULL;
