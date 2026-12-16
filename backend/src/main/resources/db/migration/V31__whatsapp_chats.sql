-- Where each player's chat with the bot is up to (COURTAL-224, decision D30). The phone number is the player's WhatsApp number;
-- it is never returned by any Courtal API and the row is deleted after 30 days without a message. The name is what
-- the player asked to book under. Bookings themselves live in the venue calendar, never here.
CREATE TABLE whatsapp_chats (
    phone           TEXT PRIMARY KEY,
    language        TEXT        NOT NULL CHECK (language IN ('ro', 'en')),
    name            TEXT,
    step            TEXT        NOT NULL,
    venue_id        UUID,
    sport_id        TEXT,
    day             DATE,
    length_minutes  INTEGER,
    starts_at       TIMESTAMPTZ,
    page            INTEGER     NOT NULL DEFAULT 0,
    booking_key     UUID,
    last_message_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX whatsapp_chats_last_message_at ON whatsapp_chats (last_message_at);
