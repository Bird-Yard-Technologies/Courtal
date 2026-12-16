-- The WhatsApp booking bot (COURTAL-223, decision D30).

-- Meta may send the same message more than once. Each message id is kept for a week, so a repeat is skipped.
-- The id is Meta's (wamid...); no phone number or text is stored here.
CREATE TABLE whatsapp_seen_messages (
    message_id TEXT PRIMARY KEY,
    seen_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX whatsapp_seen_messages_seen_at ON whatsapp_seen_messages (seen_at);
