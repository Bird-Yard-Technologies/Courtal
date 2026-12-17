-- Who manages a venue in the calendar (COURTAL-234, decision D31). A management account is an ordinary Courtal
-- account linked to a venue; a venue can have several, all with the same rights. Nobody signs up to it alone: the
-- Courtal team adds venues and admins.
CREATE TABLE venue_admins (
    id         UUID PRIMARY KEY,
    venue_id   UUID        NOT NULL REFERENCES managed_venues (id) ON DELETE CASCADE,
    user_id    UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- True when Courtal made the account for them: it has a random password nobody knows until they choose one
    -- with the invitation, and they count as invited until then.
    created_account BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT venue_admins_once UNIQUE (venue_id, user_id)
);

CREATE INDEX venue_admins_user ON venue_admins (user_id);
