-- A player's own WhatsApp number, linked to their Courtal account (COURTAL-273, decision D35), so bookings made on
-- WhatsApp are theirs in the app too. One number per account, and one account per number. The number is never in an
-- answer of the API or in a log. It goes with the account.
CREATE TABLE whatsapp_links (
    user_id   UUID PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    -- Digits only, with the country code, as Meta writes it.
    phone     TEXT        NOT NULL UNIQUE,
    linked_at TIMESTAMPTZ NOT NULL
);

-- The one-time code a player sends from their WhatsApp to link it. Only its hash; asking again replaces it.
CREATE TABLE whatsapp_link_codes (
    user_id    UUID PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    code_hash  TEXT        NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL
);

-- Which account and WhatsApp number count as one person for the limits on OpenAI (decision D36), written as in
-- ai_usage. A pair that was taken apart still counts as one until the month is over, so unlinking and linking again
-- gives nobody a second amount. No foreign key, for the same reason as in ai_usage.
CREATE TABLE ai_links (
    account TEXT NOT NULL,
    phone   TEXT NOT NULL,
    -- The day it was taken apart in Europe/Bucharest; NULL while it is linked.
    ended   DATE,
    PRIMARY KEY (account, phone)
);

CREATE INDEX ai_links_phone ON ai_links (phone);
